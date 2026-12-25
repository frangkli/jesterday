import { ORPCError } from "@orpc/server";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { allRoutes, call, goodInputs } from "./routes.ts";
import { createWorld, inDays, type World } from "./world.ts";

// No test here goes to the internet.
vi.mock("#/server/media/page.ts", () => ({ readPage: () => null }));

let world: World;
let ann: string;
let bob: string;
let eve: string;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob, eve] = [
    await world.person("ann"),
    await world.person("bob"),
    await world.person("eve"),
  ];
});

/** "ok", or the code of the refusal. Anything else is a bug and fails the test. */
const outcome = (attempt: Promise<unknown>) =>
  attempt.then(
    () => "ok",
    (error: unknown) => {
      if (error instanceof ORPCError && error.status < 500) return error.code;
      throw error;
    },
  );

/** Routes by what they said to this person, all of them asked for something of ann's. */
async function askAll(viewer: string | null) {
  const [list, draft] = [newId(), newId()];
  const { lists, drafts } = world.as(ann);
  await lists.create({ id: list, name: "Friends", description: "", private: false });
  await drafts.save({
    id: draft,
    body: {
      parts: [],
      dueAt: null,
      quoteId: null,
      replyPolicy: "everyone",
      sensitive: false,
      tagged: [],
    },
  });
  const poll = newId();
  await world.as(bob).posts.schedule({
    id: poll,
    parts: [{ text: "Which?", poll: { options: ["Yes", "No"], minutes: 5 } }],
    dueAt: inDays(30),
  });
  await world.publish();
  const uploads = Array.from({ length: 4 }, async () => (await world.upload(ann)).id);
  const inputs = goodInputs({
    person: { id: bob, handle: "bob" },
    post: await world.post(bob),
    poll,
    me: {
      handle: "ann",
      post: await world.post(ann),
      answer: await world.answer(bob, ann),
      list,
      draft,
    },
    uploads: await Promise.all(uploads),
  });
  const said: Record<string, string[]> = {};
  for (const [route, input] of Object.entries(inputs))
    (said[await outcome(call(world.as(viewer), route, input))] ??= []).push(route);
  return said;
}

test("signed out, only what is public answers", async () => {
  const { ok, ...refused } = await askAll(null);
  expect(ok).toEqual([
    "me.get",
    "me.handle",
    "feeds.list",
    "feeds.fresh",
    "posts.get",
    "posts.replies",
    "posts.people",
    "posts.quotes",
    "people.get",
    "people.feed",
    "people.connections",
    "people.suggested",
    "search.posts",
    "search.people",
    "search.trends",
    "search.tags",
    "lists.get",
    "lists.people",
  ]);
  expect(Object.keys(refused)).toEqual(["UNAUTHORIZED"]);
});

test("nobody can touch what belongs to someone else", async () => {
  const { ok, ...refused } = await askAll(eve);
  expect(refused).toEqual({
    // With a photo, or the handle, of someone else.
    BAD_REQUEST: ["me.update", "posts.schedule", "posts.reply", "me.remove"],
    FORBIDDEN: ["posts.pin", "posts.hideReply", "lists.update", "lists.setMember", "lists.remove"],
    NOT_FOUND: ["posts.policy", "posts.remove"],
    UNAUTHORIZED: ["me.setup"],
  });
  expect(ok).toHaveLength(allRoutes().size - 13);
  const { me, lists, drafts } = world.as(ann);
  expect(await me.get()).toMatchObject({ person: { handle: "ann" }, unread: 0, scheduled: 0 });
  expect(await lists.all({ personId: bob })).toMatchObject([{ name: "Friends", has: false }]);
  expect(await drafts.list()).toHaveLength(1);
  const uploads = world.db.selectFrom("media").select("postId").where("ownerId", "=", ann);
  expect(await uploads.execute()).toEqual(Array.from({ length: 4 }, () => ({ postId: null })));
});

/** What people can do to a post, by its id. */
const actsOn = ({ posts }: ReturnType<World["as"]>, id: string) => ({
  like: () => posts.like({ id, on: true }),
  save: () => posts.save({ id, on: true }),
  vote: () => posts.vote({ id, choice: 0 }),
  reply: () => posts.reply({ id: newId(), postId: id, text: "Hi" }),
  quote: () =>
    posts.schedule({ id: newId(), parts: [{ text: "Hi" }], quoteId: id, dueAt: inDays(30) }),
  repost: () => posts.repost({ id: newId(), postId: id, dueAt: inDays(30) }),
  pin: () => posts.pin({ id, on: true }),
  hide: () => posts.hide({ id, on: true }),
  hideReply: () => posts.hideReply({ id, on: true }),
  mute: () => posts.mute({ id, on: true }),
  report: () => posts.report({ id, reason: "spam" }),
});
async function tryAll(viewer: string, id: string) {
  const said = new Set<string>();
  for (const act of Object.values(actsOn(world.as(viewer), id))) said.add(await outcome(act()));
  return [...said];
}

test("a repost, a note and a deleted reply are no posts to act on, not even for their author", async () => {
  const [post, other, note] = [await world.post(bob), await world.post(ann), newId()];
  const { posts } = world.as(bob);
  const repost = await posts.repost({ id: newId(), postId: post, dueAt: inDays(30) });
  const takenBack = await posts.repost({ id: newId(), postId: other, dueAt: inDays(30) });
  await posts.unrepost({ postId: other });
  await posts.schedule({ id: note, parts: [{ text: "Never mind" }], dueAt: inDays(30) });
  await posts.remove({ id: note });
  await world.publish();
  const deleted = await world.post(bob);
  const reply = await posts.reply({ id: newId(), postId: post, text: "Oops" });
  for (const id of [deleted, reply.id]) await posts.remove({ id });
  for (const viewer of [eve, bob]) {
    for (const { id } of [repost, takenBack])
      expect(await tryAll(viewer, id)).toEqual(["NOT_FOUND"]);
    for (const id of [note, deleted, reply.id])
      expect(await tryAll(viewer, id)).toEqual(["DELETED"]);
  }
  await world.expectRightCounts();
});

test("a block stops both sides, everywhere", async () => {
  const [byAnn, byBob, list] = [await world.post(ann), await world.post(bob), newId()];
  await world.as(ann).lists.create({ id: list, name: "Friends", description: "", private: false });
  await world.as(bob).lists.follow({ id: list, on: true });
  await world.as(ann).people.block({ id: bob, on: true });
  expect(await tryAll(bob, byAnn)).toEqual(["BLOCKED"]);
  expect(await tryAll(ann, byBob)).toEqual(["BLOCKED"]);
  expect(await outcome(world.as(bob).people.follow({ id: ann, on: true }))).toBe("FORBIDDEN");
  expect(await outcome(world.as(ann).people.follow({ id: bob, on: true }))).toBe("FORBIDDEN");
  expect(await outcome(world.as(bob).lists.get({ id: list }))).toBe("NOT_FOUND");
  expect(await outcome(world.as(bob).lists.pin({ id: list, on: true }))).toBe("NOT_FOUND");
  expect(await outcome(world.as(bob).feeds.list({ name: `list:${list}` }))).toBe("NOT_FOUND");
  expect(await outcome(world.as(ann).lists.setMember({ id: list, personId: bob, on: true }))).toBe(
    "FORBIDDEN",
  );
  // Under somebody else's post they can both write, but neither hears of the other.
  const between = await world.post(eve);
  await world.as(ann).posts.reply({ id: newId(), postId: between, text: "Hi @bob" });
  await world.as(bob).posts.reply({ id: newId(), postId: between, text: "Hi @ann" });
  for (const [viewer, author] of [
    [ann, "ann"],
    [bob, "bob"],
  ] as const) {
    const { items } = await world.as(viewer).posts.replies({ id: between });
    expect(items).toMatchObject([{ post: { author: { handle: author } } }]);
  }
  expect(await world.told()).toEqual(["eve: reply by ann", "eve: reply by bob"]);
});
