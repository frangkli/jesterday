import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";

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

const follow = (from: string, id: string, on = true) => world.as(from).people.follow({ id, on });

/** Followers and following of everyone, checked against the rows they count. */
async function counts() {
  const people = await world.db
    .selectFrom("users")
    .select(["id", "handle", "followers", "following"])
    .orderBy("handle")
    .execute();
  const rows = await world.db.selectFrom("follows").selectAll().execute();
  for (const person of people) {
    expect(person.followers).toBe(rows.filter((row) => row.followedId === person.id).length);
    expect(person.following).toBe(rows.filter((row) => row.followerId === person.id).length);
  }
  return people.map(({ handle, followers, following }) => `${handle} ${followers} ${following}`);
}

test("following counts once, tells them once, and can be undone", async () => {
  await follow(ann, bob);
  expect(await follow(ann, bob)).toEqual({
    following: true,
    notified: false,
    followsYou: false,
    muting: false,
    blocking: false,
    blockedBy: false,
  });
  expect(await follow(bob, ann)).toMatchObject({ following: true, followsYou: true });
  expect(await counts()).toEqual(["ann 1 1", "bob 1 1", "cat 0 0"]);
  expect(await world.told()).toEqual(["ann: follow by bob", "bob: follow by ann"]);
  expect(await world.heard()).toEqual([
    { kind: "inbox", to: bob },
    { kind: "inbox", to: ann },
  ]);
  expect(await follow(ann, bob, false)).toMatchObject({ following: false, followsYou: true });
  await follow(ann, bob, false);
  await follow(ann, bob);
  expect(await counts()).toEqual(["ann 1 1", "bob 1 1", "cat 0 0"]);
  expect(await world.told()).toHaveLength(2);
});

test("unfollowing does not make room for more people to tell", async () => {
  await sql`
    WITH person AS (
      INSERT INTO users (id, handle, name)
      SELECT 'p' || n, 'p' || n, 'P' FROM generate_series(1, 400) n RETURNING id
    )
    INSERT INTO notifications (id, user_id, kind, actor_id) SELECT id, id, 'follow', ${ann} FROM person`.execute(
    world.db,
  );
  await expect(follow(ann, bob)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  await sql`UPDATE notifications SET created_at = now() - interval '25 hours'`.execute(world.db);
  await follow(ann, bob);
});

test("whoever asked is told when someone posts, on the day and not before", async () => {
  const notify = (id: string, on = true) => world.as(id).people.notify({ id: ann, on });
  await expect(notify(bob)).rejects.toThrow("Follow this person first.");
  await follow(bob, ann);
  await follow(cat, ann);
  expect(await notify(bob)).toMatchObject({ following: true, notified: true });
  await world.heard();

  const post = await world.post(ann, { waiting: true });
  const theirs = await world.post(cat);
  await world.as(ann).posts.repost({ postId: theirs, id: newId(), dueAt: inDays(30) });
  expect(await world.heard()).not.toContainEqual({ kind: "inbox", to: bob });
  expect(await world.told()).not.toContain("bob: post by ann");
  await world.publish();
  expect((await world.told()).filter((line) => line.startsWith("bob"))).toEqual([
    "bob: post by ann",
  ]);
  const { items } = await world.as(bob).notifications.list({});
  expect(items).toMatchObject([{ kind: "post", post: { id: post }, people: [{ handle: "ann" }] }]);

  // It ends with following, and doesn't come back by itself.
  await follow(bob, ann, false);
  expect(await follow(bob, ann)).toMatchObject({ following: true, notified: false });
});

test("many at once keep the numbers right", async () => {
  const everyone = [ann, bob, cat];
  const pairs = everyone.flatMap((from) =>
    everyone.filter((to) => to !== from).map((to) => ({ from, to })),
  );
  await Promise.all(
    [...pairs, ...pairs, ...pairs].map(({ from, to }, index) => follow(from, to, index % 4 !== 0)),
  );
  expect(await counts()).toHaveLength(3);
});

describe("a block", () => {
  test("ends following both ways and stops a new one, but not for others", async () => {
    await follow(ann, bob);
    await follow(bob, ann);
    await follow(cat, bob);
    expect(await world.as(ann).people.block({ id: bob, on: true })).toMatchObject({
      following: false,
      followsYou: false,
      blocking: true,
    });
    expect(await counts()).toEqual(["ann 0 0", "bob 1 0", "cat 0 1"]);
    await expect(follow(ann, bob)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(follow(bob, ann)).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(await world.as(ann).people.block({ id: bob, on: false })).toMatchObject({
      blocking: false,
      following: false,
    });
    await follow(bob, ann);
  });

  test("wins from a follow at the same moment", async () => {
    await Promise.allSettled([
      follow(bob, ann),
      world.as(ann).people.block({ id: bob, on: true }),
      follow(bob, ann),
    ]);
    expect(await counts()).toEqual(["ann 0 0", "bob 0 0", "cat 0 0"]);
  });
});

test("a mute is for you only, and they stay followed", async () => {
  await follow(ann, bob);
  expect(await world.as(ann).people.mute({ id: bob, on: true })).toMatchObject({
    following: true,
    muting: true,
  });
  expect((await world.as(ann).people.get({ handle: "bob" })).relation).toMatchObject({
    muting: true,
  });
  expect(JSON.stringify(await world.as(bob).people.get({ handle: "ann" }))).not.toContain(
    '"muting":true',
  );
});

test("nothing works on yourself, on nobody, or signed out", async () => {
  const { people } = world.as(ann);
  for (const act of [people.follow, people.mute, people.block]) {
    await expect(act({ id: ann, on: true })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(act({ id: "0".repeat(16), on: true })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  }
  await expect(people.report({ id: ann, reason: "spam" })).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  await expect(world.as(null).people.follow({ id: ann, on: true })).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  await people.report({ id: bob, reason: "spam" });
  expect(
    await world.db.selectFrom("reports").select(["reporterId", "userId", "postId"]).execute(),
  ).toEqual([{ reporterId: ann, userId: bob, postId: null }]);
});
