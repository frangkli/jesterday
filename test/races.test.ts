import { ORPCError } from "@orpc/server";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { call, goodInputs } from "./routes.ts";
import { createWorld, inDays, type World } from "./world.ts";

// No test here goes to the internet.
vi.mock("#/server/media/page.ts", () => ({ readPage: () => null }));

let world: World;
let ann: string;
let bob: string;
let cat: string;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob, cat] = [
    await world.person("ann"),
    await world.person("bob"),
    await world.person("cat"),
  ];
  await world.heard();
});

/** What went wrong, or null. Being refused is an answer too, as long as it has a reason. */
const failure = (attempt: Promise<unknown>) =>
  attempt.then(
    () => null,
    (error: unknown) => (error instanceof ORPCError && error.status < 500 ? null : String(error)),
  );

const write = (more: object = {}) => ({
  id: newId(),
  parts: [{ text: "Hello @bob #now" }],
  dueAt: inDays(30),
  ...more,
});

test("every request can be sent five times at once and counts once", async () => {
  const list = newId();
  const { lists } = world.as(ann);
  await lists.create({ id: list, name: "Friends", description: "", private: false });
  const { id: poll } = await world
    .as(bob)
    .posts.schedule(
      write({ parts: [{ text: "Which?", poll: { options: ["Yes", "No"], minutes: 5 } }] }),
    );
  await world.publish();
  const inputs = goodInputs({
    person: { id: bob, handle: "bob" },
    post: await world.post(bob),
    poll,
    me: {
      handle: "ann",
      post: await world.post(ann),
      answer: await world.answer(bob, ann),
      list,
      draft: newId(),
    },
    uploads: await Promise.all(Array.from({ length: 4 }, async () => (await world.upload(ann)).id)),
  });
  // The second time there may be nothing left to remove.
  delete inputs["lists.remove"];
  delete inputs["me.remove"];
  const failures: Record<string, unknown> = {};
  for (const [route, input] of Object.entries(inputs)) {
    const sent = Array.from({ length: 5 }, () => call(world.as(ann), route, input));
    for (const result of await Promise.allSettled(sent))
      if (result.status === "rejected") failures[route] = String(result.reason);
  }
  expect(failures).toEqual({
    // The first one took the photo.
    "me.update": "Error: That photo is missing. Add it again.",
    "me.setup": "Error: Sign in first.",
  });
  await world.expectRightCounts();
  const count = async (table: "posts" | "likes" | "saves" | "pollVotes" | "reports" | "follows") =>
    (await world.db.selectFrom(table).selectAll().execute()).length;
  // The poll, the other post, the scheduled one, the reply, the repost that was taken back, the one
  // that was deleted, and the answer that was hidden with the post it is under.
  expect(await count("posts")).toBe(8);
  for (const table of ["likes", "saves", "pollVotes", "follows"] as const)
    expect([table, await count(table)]).toEqual([table, 1]);
  expect(await count("reports")).toBe(2);
});

describe("at the same moment", () => {
  test("a post goes out and is deleted", async () => {
    for (let round = 0; round < 20; round++) {
      const quoted = await world.post(bob);
      const { id } = await world.as(ann).posts.schedule(write({ quoteId: quoted, tagged: [cat] }));
      await world.heard();
      await Promise.all([world.publish(), world.as(ann).posts.remove({ id }), world.publish()]);
      const heard = await world.heard();
      const about = heard.flatMap((event) => ("id" in event && event.id === id ? event.kind : []));
      expect([[], ["published", "deleted"]]).toContainEqual(about);
    }
    expect(await world.told()).toEqual([]);
    expect(await world.db.selectFrom("hashtags").select("tag").execute()).toEqual([]);
    expect(await world.db.selectFrom("postPeople").select("userId").execute()).toEqual([]);
    await world.expectRightCounts();
  });

  test("a post is deleted and someone schedules a repost of it", async () => {
    for (let round = 0; round < 20; round++) {
      const post = await world.post(bob);
      const repost = { id: newId(), postId: post, dueAt: inDays(30) };
      const [refused] = await Promise.all([
        failure(world.as(ann).posts.repost(repost)),
        world.as(bob).posts.remove({ id: post }),
      ]);
      expect(refused).toBeNull();
    }
    const kept = await world.as(ann).scheduled.list();
    expect(kept.every(({ post }) => "gone" in post)).toBe(true);
  });

  test("two people save something under one id", async () => {
    for (let round = 0; round < 10; round++) {
      const [id, post] = [newId(), await world.post(cat)];
      const failures = await Promise.all([
        failure(world.as(ann).posts.schedule(write({ id }))),
        failure(world.as(ann).posts.reply({ id, postId: post, text: "Hi" })),
        failure(world.as(bob).posts.schedule(write({ id }))),
        failure(world.as(bob).posts.repost({ id, postId: post, dueAt: inDays(30) })),
      ]);
      expect(failures).toEqual([null, null, null, null]);
    }
    expect((await world.db.selectFrom("posts").select("id").execute()).length).toBe(20);
    await world.expectRightCounts();
  });

  test("someone leaves, their posts go out, and others still answer them", async () => {
    for (let round = 0; round < 5; round++) {
      const handle = `leaver${round}`;
      const leaver = await world.person(handle);
      const [theirs, hers] = [await world.post(leaver), await world.post(ann)];
      await world.as(leaver).people.follow({ id: ann, on: true });
      await world.as(leaver).posts.like({ id: hers, on: true });
      const text = `Hello @${handle}`;
      for (let count = 0; count < 5; count++) {
        await world.as(leaver).posts.schedule(write({ quoteId: hers }));
        await world.as(bob).posts.schedule(write({ quoteId: theirs, tagged: [leaver] }));
      }
      await world.as(cat).posts.repost({ id: newId(), postId: theirs, dueAt: inDays(30) });
      const failures = await Promise.all([
        world.publish(),
        world.as(leaver).me.remove({ handle }),
        world.publish(),
        ...[ann, bob, cat].flatMap((id) => {
          const { posts, people } = world.as(id);
          return [
            posts.like({ id: theirs, on: true }),
            posts.reply({ id: newId(), postId: theirs, text }),
            posts.reply({ id: newId(), postId: hers, text }),
            posts.schedule(write({ parts: [{ text }], tagged: [leaver] })),
            people.follow({ id: leaver, on: true }),
          ].map(failure);
        }),
      ]);
      expect(failures.filter((one) => typeof one === "string")).toEqual([]);
      expect(
        await world.db.selectFrom("posts").select("id").where("authorId", "=", leaver).execute(),
      ).toEqual([]);
    }
    await world.expectRightCounts();
  });
});

const pick = <Item>(items: readonly Item[]) => items[Math.floor(Math.random() * items.length)]!;

test("any mix of everything leaves every number right", { timeout: 120_000 }, async () => {
  const people = [ann, bob, cat, await world.person("dan"), await world.person("eve")];
  const ids = await Promise.all(people.flatMap((id) => [world.post(id), world.post(id)]));
  const newPost = () => ids[ids.push(newId()) - 1]!;
  const act = () => {
    const api = world.as(pick(people));
    const [id, person, on] = [pick(ids.slice(-40)), pick(people), Math.random() < 0.6];
    const dueAt = inDays(9);
    const poll = { options: ["Yes", "No"], minutes: 5 };
    return pick<() => Promise<unknown>>([
      () => api.posts.like({ id, on }),
      () => api.posts.save({ id, on }),
      () => api.posts.vote({ id, choice: 1 }),
      () => api.posts.seen({ ids: ids.slice(-100) }),
      () => api.posts.reply({ id: newPost(), postId: id, text: "@ann #a" }),
      () => api.posts.schedule(write({ id: newPost(), quoteId: id, dueAt, tagged: [person] })),
      () => api.posts.schedule(write({ id: newPost(), parts: [{ text: "Which?", poll }], dueAt })),
      () => api.posts.repost({ id: newId(), postId: id, dueAt }),
      () => api.posts.unrepost({ postId: id }),
      () => api.posts.pin({ id, on }),
      () => api.people.follow({ id: person, on }),
      () => api.people.block({ id: person, on: Math.random() < 0.3 }),
      () => world.publish(),
      () => world.publish(),
      ...(Math.random() < 0.5 ? [() => api.posts.remove({ id })] : []),
    ])();
  };
  const failures = new Set<string | null>();
  const worker = async () => {
    for (let count = 0; count < 100; count++) failures.add(await failure(act()));
  };
  await Promise.all(Array.from({ length: 10 }, worker));
  expect([...failures]).toEqual([null]);
  await world.expectRightCounts();
});
