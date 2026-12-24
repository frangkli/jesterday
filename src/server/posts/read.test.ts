import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";
import { toJson } from "./parts.ts";
import { loadPosts } from "./read.ts";

let world: World;
let ann: string;
let bob: string;

beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob] = [await world.person("ann"), await world.person("bob")];
});

const load = async (viewer: string | null, id: string) =>
  (await loadPosts(world.db, viewer, [id])).get(id)!;
const block = (blockerId: string, blockedId: string) =>
  world.db.insertInto("blocks").values({ blockerId, blockedId }).execute();
const quote = async (author: string, quoteId: string, waiting = false) => {
  const id = await world.post(author, { waiting });
  await world.db.updateTable("posts").set({ quoteId }).where("id", "=", id).execute();
  return id;
};

test("answers for every id, once, whatever it is", async () => {
  const [post, waiting] = [await world.post(ann), await world.post(ann, { waiting: true })];
  const { id: repost } = await world
    .as(bob)
    .posts.repost({ id: newId(), postId: post, dueAt: inDays(8) });
  const unknown = newId();
  const found = await loadPosts(world.db, bob, [post, post, waiting, repost, unknown]);
  expect([...found.keys()]).toEqual([post, waiting, repost, unknown]);
  expect(found.get(post)).toMatchObject({ id: post });
  for (const id of [waiting, repost, unknown])
    expect(found.get(id)).toEqual({ id, gone: "missing" });
  expect(await loadPosts(world.db, bob, [])).toEqual(new Map());
});

describe("who may see a post", () => {
  test("while it waits, only its author", async () => {
    const quoted = await world.post(bob, { text: "Quoted" });
    const id = await quote(ann, quoted, true);
    expect(await load(ann, id)).toMatchObject({
      publishedAt: null,
      canReply: false,
      quote: { parts: [{ text: "Quoted" }] },
    });
    for (const viewer of [bob, null])
      expect(await load(viewer, id)).toEqual({ id, gone: "missing" });
    // A quote that points at it says no more.
    const by = await quote(bob, id);
    expect(await load(bob, by)).toMatchObject({ quote: { id, gone: "missing" } });
  });

  test("once deleted, nobody, and the reason stays secret until the day it was due", async () => {
    const [waiting, live] = [await world.post(ann, { waiting: true }), await world.post(ann)];
    await world.as(ann).posts.remove({ id: waiting });
    await world.as(ann).posts.remove({ id: live });
    for (const viewer of [ann, bob, null]) {
      expect(await load(viewer, waiting)).toEqual({ id: waiting, gone: "missing" });
      expect(await load(viewer, live)).toEqual({ id: live, gone: "deleted" });
    }
    await world.publish();
    expect(await load(bob, waiting)).toEqual({ id: waiting, gone: "deleted" });
  });

  test("a block works both ways, also inside a quote", async () => {
    const cat = await world.person("cat");
    const post = await world.post(ann);
    const by = await quote(cat, post);
    await block(ann, bob);
    const own = await world.post(bob);
    expect(await load(bob, post)).toEqual({ id: post, gone: "blocked" });
    expect(await load(ann, own)).toEqual({ id: own, gone: "blocked" });
    expect(await load(bob, by)).toMatchObject({ quote: { id: post, gone: "blocked" } });
    for (const viewer of [ann, cat, null])
      expect(await load(viewer, by)).toMatchObject({
        quote: { id: post, author: { handle: "ann" } },
      });
  });

  test("a mute hides nothing here", async () => {
    const post = await world.post(ann);
    await world.db.insertInto("mutes").values({ muterId: bob, mutedId: ann }).execute();
    expect(await load(bob, post)).toMatchObject({ id: post });
  });
});

describe("what a post says", () => {
  test("has addresses for its files, and a still picture for what moves", async () => {
    const id = await world.post(ann);
    const file = { width: 400, height: 300, seconds: null, alt: "", color: null };
    const media = [
      { ...file, id: "a", kind: "image", key: "a.webp", smallKey: "a-small.webp" },
      { ...file, id: "b", kind: "image", key: "b.webp", smallKey: null },
      { ...file, id: "c", kind: "video", key: "c.mp4", smallKey: "c.webp", seconds: 9.5 },
      { ...file, id: "d", kind: "gif", key: "https://gif.example/d.mp4", smallKey: null },
    ];
    await world.db
      .updateTable("posts")
      .set({ parts: toJson([{ text: "", media, poll: null, link: null }]) })
      .where("id", "=", id)
      .execute();
    expect(await load(bob, id)).toMatchObject({
      parts: [
        {
          media: [
            { url: "/media/a.webp", small: "/media/a-small.webp", poster: null },
            { url: "/media/b.webp", small: "/media/b.webp", poster: null },
            { url: "/media/c.mp4", small: "/media/c.mp4", poster: "/media/c.webp", seconds: 9.5 },
            { url: "https://gif.example/d.mp4", small: "https://gif.example/d.mp4", poster: null },
          ],
        },
      ],
    });
  });

  test("shows a link only when its page had something to show", async () => {
    const card = { url: "https://a.com", site: "a.com", title: "A", description: "", image: null };
    await world.db
      .insertInto("linkCards")
      .values([
        { url: "https://a.com", card: JSON.stringify(card) },
        { url: "https://b.com", card: null },
      ])
      .execute();
    const id = await world.post(ann);
    const part = (link: string | null) => ({ text: "x", media: [], poll: null, link });
    await world.db
      .updateTable("posts")
      .set({
        parts: toJson([
          part("https://a.com"),
          part("https://b.com"),
          part("https://c.com"),
          part(null),
        ]),
      })
      .where("id", "=", id)
      .execute();
    expect((await world.as(bob).posts.get({ id })).post).toMatchObject({
      parts: [{ link: card }, { link: null }, { link: null }, { link: null }],
    });
  });

  test("has three parts in a list and all of them on its own page", async () => {
    const id = await world.post(ann);
    const part = (text: string, link: string | null = null) => ({
      text,
      media: [],
      poll: null,
      link,
    });
    await world.db
      .updateTable("posts")
      .set({ parts: toJson(["1", "2", "3", "4", "5"].map((text) => part(text))), hasMedia: true })
      .where("id", "=", id)
      .execute();
    const by = await quote(bob, id);
    const texts = (post: unknown) =>
      expect.objectContaining({
        partCount: 5,
        parts: (post === "whole" ? ["1", "2", "3", "4", "5"] : ["1", "2", "3"]).map((text) =>
          expect.objectContaining({ text }),
        ),
      });
    const { posts, people, feeds } = world.as(bob);
    expect((await posts.get({ id })).post).toEqual(texts("whole"));
    expect((await posts.get({ id: by })).post.quote).toEqual(texts("short"));
    const { rows } = await feeds.list({ name: "for-you" });
    expect(rows).toMatchObject([
      { post: { id: by, partCount: 1, quote: texts("short") } },
      { post: texts("short") },
    ]);
    // Any part can have the photo that someone looks for there.
    const media = await people.feed({ handle: "ann", tab: "media" });
    expect(media.rows).toMatchObject([{ post: texts("whole") }]);
  });

  test("names people as they are called today", async () => {
    const id = await world.post(ann);
    await world.db
      .updateTable("users")
      .set({ name: "Ann Lee", avatar: "ann.webp" })
      .where("id", "=", ann)
      .execute();
    expect(await load(bob, id)).toMatchObject({
      author: { name: "Ann Lee", avatar: "/media/ann.webp" },
    });
  });

  test("names who a reply answers, even when that is gone", async () => {
    const root = await world.post(ann);
    const reply = await world.post(bob, { parentId: root, rootId: root });
    const answer = { replyTo: { id: root, rootId: root, author: { handle: "ann" } } };
    expect(await load(null, reply)).toMatchObject({ kind: "reply", ...answer });
    await world.as(ann).posts.remove({ id: root });
    expect(await load(null, reply)).toMatchObject(answer);
    // The account is gone as well.
    await world.db.deleteFrom("users").where("id", "=", ann).execute();
    expect(await load(null, reply)).toMatchObject({ replyTo: { id: root, author: null } });
  });
});

test("what is yours is only yours", async () => {
  const id = await world.post(ann);
  const api = world.as(bob).posts;
  await api.like({ id, on: true });
  await api.save({ id, on: true });
  await api.mute({ id, on: true });
  await api.repost({ postId: id, id: newId(), dueAt: inDays(8) });
  const nothing = { liked: false, saved: false, repost: null, pinned: false, muted: false };
  expect(await load(bob, id)).toMatchObject({
    mine: { liked: true, saved: true, muted: true, pinned: false, repost: { live: false } },
  });
  for (const viewer of [ann, null]) expect(await load(viewer, id)).toMatchObject({ mine: nothing });
});
