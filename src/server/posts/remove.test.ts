import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";
import { removeFiles, storage } from "../media/storage.ts";

vi.mock("../media/storage.ts", { spy: true });

let world: World;
let ann: string;
let bob: string;
let cat: string;

beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  vi.mocked(removeFiles).mockClear();
  await world.db.deleteFrom("users").execute();
  [ann, bob, cat] = [
    await world.person("ann"),
    await world.person("bob"),
    await world.person("cat"),
  ];
  await world.heard();
});

const rowOf = (id: string) =>
  world.db.selectFrom("posts").selectAll().where("id", "=", id).executeTakeFirst();

async function schedulePhoto(quoteId?: string) {
  const photo = await world.upload(ann);
  const { id } = await world.as(ann).posts.schedule({
    id: newId(),
    parts: [{ text: "Hi @bob, a #secret", media: [{ id: photo.id }] }],
    dueAt: inDays(30),
    tagged: [cat],
    quoteId,
  });
  return { id, key: photo.key };
}

async function traces(id: string) {
  const tables = [
    "postPeople",
    "likes",
    "saves",
    "pollVotes",
    "hashtags",
    "notifications",
    "media",
  ] as const;
  const counts = await Promise.all(
    tables.map((table) =>
      world.db.selectFrom(table).select("postId").where("postId", "=", id).execute(),
    ),
  );
  return counts.flat().length;
}

describe("deleted while it waits", () => {
  test("is emptied at once, and only a note goes out on the day", async () => {
    const quoted = await world.post(bob);
    const { id, key } = await schedulePhoto(quoted);
    await world.heard();
    await world.as(ann).posts.remove({ id });
    expect(await rowOf(id)).toMatchObject({ parts: [], quoteId: null, publishedAt: null });
    expect(await traces(id)).toBe(0);
    expect(await world.db.selectFrom("media").select("id").execute()).toEqual([]);
    expect(removeFiles).toHaveBeenCalledExactlyOnceWith([key]);
    expect(await storage().has(key)).toBe(false);
    expect(await world.heard()).toEqual([{ kind: "scheduled", to: ann }]);
    expect(await world.as(ann).scheduled.list()).toEqual([]);
    await expect(world.as(ann).posts.get({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(await world.publish()).toBe(1);
    expect((await rowOf(id))?.publishedAt).not.toBeNull();
    expect(await world.heard()).toEqual([]);
    expect(await world.told()).toEqual([]);
    // From now on everyone may know that something was deleted.
    await expect(world.as(bob).posts.get({ id })).rejects.toMatchObject({
      code: "DELETED",
      status: 410,
      defined: true,
    });
    await world.expectRightCounts();
  });
});

describe("deleted after it went out", () => {
  test("takes everything with it", async () => {
    const quoted = await world.post(bob);
    const { id, key } = await schedulePhoto(quoted);
    await world.publish();
    const reply = await world.as(cat).posts.reply({ id: newId(), postId: id, text: "Nice" });
    await world.as(bob).posts.like({ id, on: true });
    await world.as(cat).posts.save({ id, on: true });
    await world.as(bob).posts.repost({ postId: id, id: newId(), dueAt: inDays(8) });
    await world.publish();
    await world.as(cat).posts.repost({ postId: id, id: newId(), dueAt: inDays(8) });
    await world.as(ann).posts.pin({ id, on: true });
    expect((await world.as(ann).posts.get({ id })).post).toMatchObject({
      mine: { pinned: true },
      counts: { replies: 1, reposts: 1, likes: 1, saves: 1 },
    });
    await world.expectRightCounts();
    await world.heard();

    await world.as(ann).posts.remove({ id });
    expect(await rowOf(id)).toMatchObject({
      parts: [],
      search: null,
      quoteId: null,
      hasMedia: false,
    });
    expect(await traces(id)).toBe(0);
    expect(removeFiles).toHaveBeenCalledExactlyOnceWith([key]);
    // The repost that was out is gone, and the one that waits won't go out.
    expect(
      await world.db.selectFrom("posts").select("authorId").where("kind", "=", "repost").execute(),
    ).toEqual([{ authorId: cat }]);
    expect(
      await world.db
        .selectFrom("users")
        .select("id")
        .where("pinnedPostId", "is not", null)
        .execute(),
    ).toEqual([]);
    // What others wrote stays, and says that something is missing.
    expect(await world.as(bob).posts.get({ id: reply.id })).toMatchObject({
      above: [{ id, gone: "deleted" }],
    });
    const heard = await world.heard();
    expect(heard).toContainEqual({ kind: "deleted", id, authorId: ann });
    expect(heard).toContainEqual({ kind: "scheduled", to: cat });
    expect(heard).toContainEqual({
      kind: "counts",
      id: quoted,
      counts: { replies: 0, reposts: 0, quotes: 0, likes: 0 },
    });
    await world.expectRightCounts();

    await world.as(ann).posts.remove({ id });
    expect(await world.heard()).toEqual([]);
    await world.expectRightCounts();
  });

  test("a reply lowers the count of its parent", async () => {
    const post = await world.post(bob);
    const { id } = await world.as(ann).posts.reply({ id: newId(), postId: post, text: "Hi" });
    expect(await world.told()).toEqual(["bob: reply by ann"]);
    await world.as(ann).posts.remove({ id });
    expect(await world.told()).toEqual([]);
    expect((await world.as(bob).posts.get({ id: post })).post.counts.replies).toBe(0);
    expect((await world.as(bob).posts.replies({ id: post })).items).toEqual([]);
    await world.expectRightCounts();
  });
});

test("only its author can delete a post", async () => {
  const id = await world.post(ann);
  await expect(world.as(bob).posts.remove({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await rowOf(id)).toMatchObject({ deletedAt: null });
});

test("a file that can’t be removed keeps its row, for the clean-up", async () => {
  const error = vi.spyOn(console, "error").mockReturnValue();
  vi.mocked(removeFiles).mockRejectedValueOnce(new Error("The bucket is away"));
  const { id } = await schedulePhoto();
  await world.as(ann).posts.remove({ id });
  expect(await rowOf(id)).toMatchObject({ parts: [] });
  expect(await world.db.selectFrom("media").select("postId").execute()).toEqual([{ postId: null }]);
  expect(error).toHaveBeenCalledOnce();
  error.mockRestore();
});

describe("a repost", () => {
  let post: string;
  beforeEach(async () => {
    post = await world.post(bob, { text: "Worth repeating" });
  });
  const repost = (viewer: string, more: { id?: string; postId?: string; dueAt?: string } = {}) =>
    world.as(viewer).posts.repost({ id: newId(), postId: post, dueAt: inDays(30), ...more });
  const mine = async () => (await world.as(ann).posts.get({ id: post })).post.mine.repost;

  test("waits like a post, then counts and tells both", async () => {
    const item = await repost(ann);
    expect(item).toMatchObject({ what: "repost", post: { id: post, counts: { reposts: 0 } } });
    expect(await mine()).toEqual({ id: item.id, dueAt: item.dueAt, live: false });
    expect((await world.as(cat).posts.get({ id: post })).post.mine.repost).toBeNull();
    expect(await world.as(ann).scheduled.list()).toEqual([item]);
    expect(await world.told()).toEqual([]);

    await world.publish();
    expect(await mine()).toMatchObject({ id: item.id, live: true });
    expect(await world.told()).toEqual(["ann: published by ann", "bob: repost by ann"]);
    expect(await world.heard()).toContainEqual({
      kind: "published",
      id: item.id,
      authorId: ann,
      repostOf: post,
    });
    expect((await world.as(cat).posts.people({ id: post, what: "reposts" })).items).toMatchObject([
      { handle: "ann" },
    ]);
    await world.expectRightCounts();
  });

  test("a second one returns the first", async () => {
    const id = newId();
    const [first, same, other] = [
      await repost(ann, { id }),
      await repost(ann, { id }),
      await repost(ann, { dueAt: inDays(60) }),
    ];
    expect([same, other]).toEqual([first, first]);
  });

  test("checks the wait and what is reposted", async () => {
    await expect(repost(ann, { dueAt: inDays(1) })).rejects.toMatchObject({ code: "TOO_SOON" });
    await expect(repost(ann, { postId: newId() })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const { id } = await repost(ann);
    await world.publish();
    await expect(repost(cat, { postId: id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  test("taken back while it waits, leaves a note on its day", async () => {
    const { id } = await repost(ann);
    await world.heard();
    await world.as(ann).posts.unrepost({ postId: post });
    expect(await world.heard()).toEqual([
      { kind: "scheduled", to: ann },
      { kind: "mine", to: ann, id: post, mine: { repost: null } },
    ]);
    expect(await mine()).toBeNull();
    await world.publish();
    expect(await rowOf(id)).toMatchObject({
      deletedAt: expect.any(Date),
      publishedAt: expect.any(Date),
    });
    expect(await world.told()).toEqual([]);
    await world.expectRightCounts();
  });

  test("taken back when live, leaves a note, and can be done again", async () => {
    const { id } = await repost(ann);
    await world.publish();
    await world.heard();
    // From the scheduled list or a feed, by its own id.
    await world.as(ann).posts.remove({ id });
    const note = await rowOf(id);
    expect(note).toMatchObject({ deletedAt: expect.any(Date) });
    expect(await world.heard()).toEqual([
      { kind: "counts", id: post, counts: { replies: 0, reposts: 0, quotes: 0, likes: 0 } },
      { kind: "deleted", id, authorId: ann, repostOf: post, dueAt: note!.dueAt.toISOString() },
    ]);
    await world.as(ann).posts.unrepost({ postId: post });
    expect(await world.heard()).toEqual([]);

    await repost(ann);
    await world.publish();
    expect(await world.told()).toEqual(["ann: published by ann", "bob: repost by ann"]);
    await world.expectRightCounts();
  });

  test("disappears without a note when the original is deleted or out of reach", async () => {
    const [byAnn, byCat] = [await repost(ann), await repost(cat)];
    await world.db.insertInto("blocks").values({ blockerId: bob, blockedId: ann }).execute();
    await world.publish();
    expect(await rowOf(byAnn.id)).toBeUndefined();
    expect(await world.told()).toEqual(["bob: repost by cat", "cat: published by cat"]);
    await world.expectRightCounts();
    await world.as(bob).posts.remove({ id: post });
    expect(await rowOf(byCat.id)).toBeUndefined();
    await world.expectRightCounts();
  });

  test("of a post that is deleted meanwhile stays in the list until its day, and is not counted", async () => {
    const [first, second] = [
      await repost(ann),
      await repost(ann, { postId: await world.post(cat) }),
    ];
    const waiting = async () => (await world.as(ann).me.get()).scheduled;
    expect(await waiting()).toBe(2);
    await world.as(bob).posts.remove({ id: post });
    await world.db.insertInto("blocks").values({ blockerId: cat, blockedId: ann }).execute();
    expect(await world.as(ann).scheduled.list()).toMatchObject([
      { id: first.id, post: { gone: "deleted" }, originalAuthor: { handle: "bob" } },
      { id: second.id, post: { gone: "blocked" }, originalAuthor: { handle: "cat" } },
    ]);
    expect(await waiting()).toBe(0);

    // Taken off the list there is no note either, because it would have left none.
    await world.as(ann).posts.remove({ id: first.id });
    expect(await rowOf(first.id)).toBeUndefined();
    await world.publish();
    expect(await rowOf(second.id)).toBeUndefined();
    expect(await world.as(ann).scheduled.list()).toEqual([]);
    expect(await world.told()).toEqual([]);
    await world.expectRightCounts();
  });

  test("of an original that is deleted while the publisher runs", async () => {
    for (let round = 0; round < 15; round++) {
      const original = await world.post(bob);
      await repost(ann, { postId: original });
      await repost(cat, { postId: original });
      await Promise.all([
        world.publish(),
        world.publish(),
        world.as(bob).posts.remove({ id: original }),
      ]);
    }
    // Whatever was being deleted at that moment waits for the next round.
    await world.publish();
    expect(
      await world.db.selectFrom("posts").select("id").where("kind", "=", "repost").execute(),
    ).toEqual([]);
    await world.expectRightCounts();
  });
});
