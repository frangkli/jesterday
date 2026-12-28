import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";

let world: World;
let ann: string;
let bob: string;
let post: string;

beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob] = [await world.person("ann"), await world.person("bob")];
  post = await world.post(ann);
  await world.heard();
});

const read = async (viewer: string | null, id = post) =>
  (await world.as(viewer).posts.get({ id })).post;

describe("likes and saves", () => {
  test("set rather than toggle", async () => {
    const like = (on: boolean) => world.as(bob).posts.like({ id: post, on });
    expect(await like(true)).toMatchObject({ likes: 1 });
    expect(await like(true)).toMatchObject({ likes: 1 });
    expect((await read(bob)).mine.liked).toBe(true);
    expect((await read(ann)).mine.liked).toBe(false);
    expect(await like(false)).toMatchObject({ likes: 0 });
    expect(await like(false)).toMatchObject({ likes: 0 });
    expect(await like(true)).toMatchObject({ likes: 1 });
    expect(await world.told()).toEqual(["ann: like by bob"]);

    const save = (on: boolean) => world.as(bob).posts.save({ id: post, on });
    expect(await save(true)).toMatchObject({ saves: 1, likes: 1 });
    expect(await save(true)).toMatchObject({ saves: 1 });
    expect((await world.as(bob).posts.saved({})).rows).toMatchObject([{ post: { id: post } }]);
    expect((await world.as(ann).posts.saved({})).rows).toEqual([]);
    expect(await save(false)).toMatchObject({ saves: 0 });
    // Nobody hears that a post was saved.
    expect(await world.told()).toEqual(["ann: like by bob"]);
    await world.expectRightCounts();
  });

  test("announce the right number when many people like at once", async () => {
    const people = await Promise.all(Array.from({ length: 40 }, (_, n) => world.person(`fan${n}`)));
    await Promise.all(people.map((id) => world.as(id).posts.like({ id: post, on: true })));
    await Promise.all(
      people.slice(0, 15).map((id) => world.as(id).posts.like({ id: post, on: false })),
    );
    const announced = (await world.heard()).flatMap((event) =>
      event.kind === "counts" ? [event.counts.likes] : [],
    );
    const up = Array.from({ length: 40 }, (_, n) => n + 1);
    const down = Array.from({ length: 15 }, (_, n) => 39 - n);
    expect(announced).toEqual([...up, ...down]);
    await world.expectRightCounts();
  });

  test("stop after a thousand in a day", async () => {
    const like = (id: string) => world.as(bob).posts.like({ id, on: true });
    const other = await world.post(ann);
    await sql`
      WITH liked AS (
        INSERT INTO posts (id, author_id, kind, due_at, published_at)
        SELECT 'liked' || n, ${ann}, 'post', now(), now() FROM generate_series(1, 999) n RETURNING id
      ), told AS (
        INSERT INTO notifications (id, user_id, kind, actor_id, post_id)
        SELECT id, ${ann}, 'like', ${bob}, id FROM liked
      )
      INSERT INTO likes (user_id, post_id) SELECT ${bob}, id FROM liked`.execute(world.db);
    expect(await like(post)).toMatchObject({ likes: 1 });
    await expect(like(other)).rejects.toMatchObject({
      status: 429,
      message: "That’s a lot of likes. Try again tomorrow.",
    });
    await sql`UPDATE notifications SET created_at = now() - interval '25 hours'`.execute(world.db);
    await sql`UPDATE likes SET created_at = now() - interval '25 hours'`.execute(world.db);
    expect(await like(other)).toMatchObject({ likes: 1 });
  });
});

describe("replies", () => {
  const reply = (viewer: string, postId = post, text = "Hi") =>
    world.as(viewer).posts.reply({ id: newId(), postId, text });

  test("are out at once, and tell the writer and whoever is mentioned", async () => {
    const cat = await world.person("cat");
    const first = await reply(bob);
    expect(first).toMatchObject({
      kind: "reply",
      replyTo: { id: post, rootId: post, author: { handle: "ann" } },
      publishedAt: expect.any(String),
    });
    expect(await world.heard()).toEqual([
      { kind: "counts", id: post, counts: { replies: 1, reposts: 0, quotes: 0, likes: 0 } },
      { kind: "inbox", to: ann },
      { kind: "reply", id: first.id, parentId: post, rootId: post },
    ]);
    const second = await reply(ann, first.id, "@bob @cat thanks");
    expect(second.replyTo).toMatchObject({ id: first.id, rootId: post });
    expect(await world.told()).toEqual([
      "ann: reply by bob",
      "bob: reply by ann",
      "cat: mention by ann",
    ]);
    expect((await read(cat)).counts.replies).toBe(1);
    await world.expectRightCounts();
  });

  test("the same request twice makes one", async () => {
    const input = { id: newId(), postId: post, text: "Once" };
    const [one, two] = await Promise.all([
      world.as(bob).posts.reply(input),
      world.as(bob).posts.reply(input),
    ]);
    expect(two).toEqual(one);
    expect((await read(bob)).counts.replies).toBe(1);
    // Later as well, when bob may not reply any more.
    await world.db.updateTable("posts").set({ replyPolicy: "mentioned" }).execute();
    expect((await world.as(bob).posts.reply(input)).id).toBe(one.id);
    await expect(world.as(ann).posts.reply(input)).rejects.toThrow("couldn’t be saved");
  });

  test("follow the rules of whoever started the conversation", async () => {
    const [friend, named] = [await world.person("friend"), await world.person("named")];
    await world.db.insertInto("follows").values({ followerId: ann, followedId: friend }).execute();
    const { id } = await world.as(ann).posts.schedule({
      id: newId(),
      parts: [{ text: "Only @named" }],
      dueAt: inDays(30),
      replyPolicy: "mentioned",
    });
    await world.publish();
    const allowed = async () =>
      (
        await Promise.all(
          [ann, bob, friend, named].map(async (viewer) => (await read(viewer, id)).canReply),
        )
      ).map(Number);
    expect(await allowed()).toEqual([1, 0, 0, 1]);
    await expect(reply(bob, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const answer = await reply(named, id);
    await expect(reply(friend, answer.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await world.as(ann).posts.policy({ id, replyPolicy: "following" });
    expect(await allowed()).toEqual([1, 0, 1, 1]);
    await reply(friend, answer.id);
    await world.as(ann).posts.policy({ id, replyPolicy: "everyone" });
    expect(await allowed()).toEqual([1, 1, 1, 1]);
    expect((await read(null, id)).canReply).toBe(false);
    await expect(world.as(bob).posts.policy({ id, replyPolicy: "everyone" })).rejects.toMatchObject(
      {
        code: "NOT_FOUND",
      },
    );
  });

  test("a post that waits can’t be answered, even by its author", async () => {
    const waiting = await world.post(ann, { waiting: true });
    await expect(reply(ann, waiting)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("check what is written", async () => {
    await expect(reply(bob, post, "  ")).rejects.toThrow("Write something first.");
    await expect(reply(bob, post, "a".repeat(281))).rejects.toThrow("280");
    expect((await read(bob)).counts.replies).toBe(0);
  });
});

describe("a poll", () => {
  const start = async () => {
    const { id } = await world.as(ann).posts.schedule({
      id: newId(),
      parts: [{ text: "Which?", poll: { options: ["Yes", "No"], minutes: 60 } }],
      dueAt: inDays(30),
    });
    await world.publish();
    return id;
  };
  const poll = async (viewer: string | null, id: string) =>
    (await read(viewer, id)).parts[0]!.poll!;

  test("takes one vote each, and shows the result only after it", async () => {
    const cat = await world.person("cat");
    const id = await start();
    const before = { choice: null, closed: false, options: [{ votes: 0 }, { votes: 0 }] };
    expect(await poll(bob, id)).toMatchObject({ ...before, total: 0 });
    const after = { choice: 1, total: 1, options: [{ votes: 0 }, { votes: 1 }] };
    expect(await world.as(bob).posts.vote({ id, choice: 1 })).toMatchObject(after);
    expect(await world.as(bob).posts.vote({ id, choice: 0 })).toMatchObject(after);
    expect(await poll(cat, id)).toMatchObject({ ...before, total: 1 });
    expect(await poll(null, id)).toMatchObject({ ...before, total: 1 });
    expect(await poll(ann, id)).toMatchObject({
      choice: null,
      options: [{ votes: 0 }, { votes: 1 }],
    });
  });

  test("refuses votes that make no sense", async () => {
    const id = await start();
    const vote = (viewer: string, choice: number, on = id) =>
      world.as(viewer).posts.vote({ id: on, choice });
    await expect(vote(ann, 0)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(vote(bob, 2)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(vote(bob, 0, post)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await vote(bob, 0);
    await world.db
      .updateTable("posts")
      .set({ pollClosesAt: new Date() })
      .where("id", "=", id)
      .execute();
    await expect(vote(await world.person("late"), 0)).rejects.toMatchObject({
      code: "CLOSED",
      defined: true,
    });
    expect(await vote(bob, 0)).toMatchObject({ closed: true, choice: 0 });
  });
});

describe("your own post", () => {
  test("can be pinned, one at a time", async () => {
    const other = await world.post(ann);
    const pin = (id: string, on: boolean) => world.as(ann).posts.pin({ id, on });
    await pin(post, true);
    await pin(other, true);
    await pin(post, false);
    expect([await read(ann), await read(ann, other)].map(({ mine }) => mine.pinned)).toEqual([
      false,
      true,
    ]);
    await pin(other, false);
    expect((await read(ann, other)).mine.pinned).toBe(false);
    await expect(world.as(bob).posts.pin({ id: post, on: true })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  test("shows who liked it to you alone", async () => {
    await world.as(bob).posts.like({ id: post, on: true });
    const likes = { id: post, what: "likes" } as const;
    expect((await world.as(ann).posts.people(likes)).items).toMatchObject([{ handle: "bob" }]);
    for (const viewer of [bob, null])
      await expect(world.as(viewer).posts.people(likes)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
  });
});

test("muting a conversation from any reply stops notifications, and can be undone", async () => {
  const { id: reply } = await world.as(bob).posts.reply({ id: newId(), postId: post, text: "Hi" });
  const mute = (on: boolean) => world.as(ann).posts.mute({ id: reply, on });
  await mute(true);
  await mute(true);
  expect((await read(ann)).mine.muted).toBe(true);
  await world.as(bob).posts.like({ id: post, on: true });
  expect(await world.told()).toEqual(["ann: reply by bob"]);
  await mute(false);
  expect((await read(ann, reply)).mine.muted).toBe(false);
});

test("hiding and reporting", async () => {
  await world.as(bob).posts.hide({ id: post, on: true });
  await world.as(bob).posts.hide({ id: post, on: true });
  expect(await world.db.selectFrom("hiddenPosts").select(["userId", "postId"]).execute()).toEqual([
    { userId: bob, postId: post },
  ]);
  await world.as(bob).posts.hide({ id: post, on: false });
  expect(await world.db.selectFrom("hiddenPosts").select("userId").execute()).toEqual([]);
  // The second time, bob found a better reason.
  await world.as(bob).posts.report({ id: post, reason: "other" });
  await world.as(bob).posts.report({ id: post, reason: "spam" });
  expect(
    await world.db
      .selectFrom("reports")
      .select(["reporterId", "userId", "postId", "reason"])
      .execute(),
  ).toEqual([{ reporterId: bob, userId: ann, postId: post, reason: "spam" }]);
});

test("a view counts once per person and day, and never your own", async () => {
  const waiting = await world.post(ann, { waiting: true });
  const mine = await world.post(bob);
  const look = (viewer: string, ...ids: string[]) => world.as(viewer).posts.seen({ ids });
  await look(bob, post, post, waiting, mine, newId());
  await Promise.all([look(bob, post), look(bob, post), look(bob)]);
  const views = async () => (await read(null)).counts.views;
  expect(await views()).toBe(1);
  await look(await world.person("cat"), post);
  expect(await views()).toBe(2);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 86_400_000);
  await look(bob, post);
  vi.mocked(Date.now).mockRestore();
  expect(await views()).toBe(3);
  expect(await world.db.selectFrom("posts").select("id").where("views", ">", 0).execute()).toEqual([
    { id: post },
  ]);
});

describe("people who blocked each other", () => {
  test("can’t reach each other’s posts in any way", async () => {
    await world.db.insertInto("blocks").values({ blockerId: ann, blockedId: bob }).execute();
    const api = world.as(bob).posts;
    const attempts = [
      api.get({ id: post }),
      api.replies({ id: post }),
      api.reply({ id: newId(), postId: post, text: "Hi" }),
      api.like({ id: post, on: true }),
      api.save({ id: post, on: true }),
      api.repost({ id: newId(), postId: post, dueAt: inDays(8) }),
      api.quotes({ id: post }),
      api.people({ id: post, what: "reposts" }),
    ];
    for (const result of await Promise.allSettled(attempts))
      expect(result).toMatchObject({
        status: "rejected",
        reason: { code: "BLOCKED", status: 403 },
      });
  });
});

test("someone who was tagged can take their name off, and only theirs", async () => {
  const cat = await world.person("cat");
  const { id } = await world.as(ann).posts.schedule({
    id: newId(),
    parts: [{ text: "With @bob" }],
    dueAt: inDays(30),
    tagged: [bob, cat],
  });
  // Nobody knows about it yet.
  await expect(world.as(cat).posts.untag({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await world.publish();
  await world.as(cat).posts.untag({ id });
  await world.as(cat).posts.untag({ id });
  expect((await read(null, id)).tagged).toMatchObject([{ handle: "bob" }]);
  // The text still mentions bob, and what he heard about that stays.
  await world.as(bob).posts.untag({ id });
  expect((await read(null, id)).tagged).toEqual([]);
  expect(await world.told()).toEqual(["ann: published", "bob: mention by ann"]);
});
