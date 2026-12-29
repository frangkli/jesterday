import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, type World } from "../../../test/world.ts";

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

const create = (owner: string, more: { name?: string; private?: boolean } = {}) =>
  world
    .as(owner)
    .lists.create({ id: newId(), name: "List", description: "", private: false, ...more });
const names = async (viewer: string) =>
  (await world.as(viewer).lists.all({})).map((list) => list.name);

test("your own list is followed by you from the start, and stays so", async () => {
  const list = await create(ann, { name: "Friends" });
  expect(list).toMatchObject({
    owner: { handle: "ann" },
    members: 0,
    followers: 1,
    mine: { following: true, pinned: false },
    has: null,
  });
  expect(await names(ann)).toEqual(["Friends"]);
  expect(await names(bob)).toEqual([]);
  await expect(world.as(ann).lists.follow({ id: list.id, on: false })).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  // Sent twice, it is still one.
  await world
    .as(ann)
    .lists.create({ id: list.id, name: "Friends", description: "", private: false });
  expect(await names(ann)).toEqual(["Friends"]);
});

test("only its owner changes a list", async () => {
  const { id } = await create(ann);
  const { lists } = world.as(bob);
  const fields = { id, name: "Mine now", description: "", private: false };
  for (const attempt of [
    () => lists.update(fields),
    () => lists.create(fields),
    () => lists.remove({ id }),
    () => lists.setMember({ id, personId: bob, on: true }),
  ])
    await expect(attempt()).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(
    await world.as(ann).lists.update({ ...fields, name: "New", description: "Why" }),
  ).toMatchObject({ name: "New", description: "Why" });
  await world.as(ann).lists.remove({ id });
  expect(await names(ann)).toEqual([]);
});

test("a private list answers everyone else like one that never existed", async () => {
  const post = await world.post(ann);
  const { id } = await create(ann, { private: true });
  await world.as(ann).lists.setMember({ id, personId: ann, on: true });
  await world.as(ann).lists.setMember({ id, personId: bob, on: true });
  const never = newId();
  for (const viewer of [bob, null]) {
    const { lists, feeds } = world.as(viewer);
    const fields = { name: "x", description: "", private: false };
    const routes: Record<string, (id: string) => Promise<unknown>> = {
      get: (list) => lists.get({ id: list }),
      members: (list) => lists.people({ id: list, what: "members" }),
      followers: (list) => lists.people({ id: list, what: "followers" }),
      feed: (list) => feeds.list({ name: `list:${list}` }),
      fresh: (list) => feeds.fresh({ name: `list:${list}`, since: "2020-01-01T00:00:00Z" }),
      follow: (list) => lists.follow({ id: list, on: true }),
      pin: (list) => lists.pin({ id: list, on: true }),
      update: (list) => lists.update({ id: list, ...fields }),
      remove: (list) => lists.remove({ id: list }),
      setMember: (list) => lists.setMember({ id: list, personId: bob, on: true }),
    };
    for (const route of Object.values(routes)) {
      const answer = (list: string) =>
        route(list).then(
          () => "fine",
          (error: Error) => error.message,
        );
      expect(await answer(id)).toBe(await answer(never));
    }
  }
  const feed = await world.as(ann).feeds.list({ name: `list:${id}` });
  expect(feed.rows.map((row) => row.key)).toEqual([post]);
});

test("a list that turns private loses its followers for good", async () => {
  const { id } = await create(ann, { name: "Open" });
  await world.as(bob).lists.follow({ id, on: true });
  expect(await names(bob)).toEqual(["Open"]);
  const fields = { id, name: "Open", description: "" };
  await world.as(ann).lists.update({ ...fields, private: true });
  expect(await names(bob)).toEqual([]);
  expect(await world.as(ann).lists.update({ ...fields, private: false })).toMatchObject({
    followers: 1,
  });
  expect(await names(bob)).toEqual([]);
});

test("at most five are pinned, and they come first in the order you pinned them", async () => {
  const lists: string[] = [];
  for (const name of ["1", "2", "3", "4", "5", "6"]) lists.push((await create(ann, { name })).id);
  const pin = (index: number, on = true) => world.as(ann).lists.pin({ id: lists[index]!, on });
  for (const index of [4, 2, 0, 1]) await pin(index);
  // Both can't be the fifth.
  const results = await Promise.allSettled([pin(3), pin(5)]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  expect((await names(ann)).slice(0, 4)).toEqual(["5", "3", "1", "2"]);
  await pin(4);
  await pin(4, false);
  expect((await names(ann)).slice(0, 3)).toEqual(["3", "1", "2"]);

  // Another order. The one that is left out stays behind the others, and a list of nobody's is ignored.
  await world.as(ann).lists.order({ ids: [lists[1]!, newId(), lists[2]!, lists[0]!] });
  expect((await names(ann)).slice(0, 4)).toEqual(["2", "3", "1", expect.stringMatching(/[46]/)]);

  // Pinning someone else's list also follows it.
  const { id } = await create(bob, { name: "Bob’s" });
  await world.as(ann).lists.pin({ id, on: true });
  expect(await world.as(ann).lists.get({ id })).toMatchObject({
    mine: { following: true, pinned: true },
    followers: 2,
  });
});

test("nobody makes lists without end, or puts everyone in them", async () => {
  const { id } = await create(ann);
  const made = await Promise.allSettled(Array.from({ length: 60 }, () => create(ann)));
  expect(made.filter(({ status }) => status === "fulfilled")).toHaveLength(49);
  // Sent again because the answer got lost.
  const again = { id, name: "List", description: "", private: false };
  expect(await world.as(ann).lists.create(again)).toMatchObject({ id });

  const fill = (people: number) =>
    sql`
      WITH person AS (
        INSERT INTO users (id, handle, name)
        SELECT gen_random_uuid(), gen_random_uuid(), 'P' FROM generate_series(1, ${people}) RETURNING id
      )
      INSERT INTO list_members (list_id, user_id) SELECT ${id}, id FROM person`.execute(world.db);
  const add = () => world.as(ann).lists.setMember({ id, personId: bob, on: true });
  await fill(400);
  await expect(add()).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  await fill(600);
  await sql`UPDATE list_members SET created_at = now() - interval '25 hours'`.execute(world.db);
  await expect(add()).rejects.toThrow("1000 people");
  await sql`DELETE FROM list_members WHERE user_id = (SELECT min(user_id) FROM list_members)`.execute(
    world.db,
  );
  await add();
});

test("says who is in your own lists, and in no one else’s", async () => {
  expect(await world.as(ann).lists.all({ personId: bob })).toEqual([]);
  const [mine, empty, theirs] = [
    await create(ann, { name: "Mine" }),
    await create(ann, { name: "Empty" }),
    await create(bob, { name: "Theirs" }),
  ];
  await world.as(ann).lists.follow({ id: theirs.id, on: true });
  await world.as(ann).lists.setMember({ id: mine.id, personId: bob, on: true });
  await world.as(ann).lists.setMember({ id: mine.id, personId: bob, on: true });
  await world.as(bob).lists.setMember({ id: theirs.id, personId: bob, on: true });
  const has = async () =>
    Object.fromEntries(
      (await world.as(ann).lists.all({ personId: bob })).map((list) => [list.name, list.has]),
    );
  expect(await has()).toEqual({ Mine: true, Empty: false, Theirs: null });
  expect((await world.as(null).lists.people({ id: mine.id, what: "members" })).items).toMatchObject(
    [{ handle: "bob" }],
  );
  await world.as(ann).lists.setMember({ id: mine.id, personId: bob, on: false });
  expect(await has()).toEqual({ Mine: false, Empty: false, Theirs: null });
  expect(empty.members).toBe(0);
});

test("people who blocked each other do not meet in lists", async () => {
  const { id } = await create(ann, { name: "Ann’s" });
  await world.as(bob).lists.follow({ id, on: true });
  await world.as(ann).lists.setMember({ id, personId: bob, on: true });
  await world.as(ann).people.block({ id: bob, on: true });
  await expect(world.as(bob).lists.get({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await names(bob)).toEqual([]);
  for (const what of ["members", "followers"] as const)
    expect(
      (await world.as(ann).lists.people({ id, what })).items.map((person) => person.handle),
    ).not.toContain("bob");
  await expect(
    world.as(ann).lists.setMember({ id, personId: bob, on: true }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});

test("whoever was put in a list finds it, and stays out of it once they leave", async () => {
  const [open, secret] = [
    await create(ann, { name: "Open" }),
    await create(ann, { name: "Secret", private: true }),
  ];
  const own = await create(bob, { name: "Own" });
  const add = (owner: string, id: string) =>
    world.as(owner).lists.setMember({ id, personId: bob, on: true });
  await add(ann, open.id);
  await add(ann, secret.id);
  await add(bob, own.id);

  const { lists } = world.as(bob);
  expect(await lists.joined()).toMatchObject([
    { name: "Open", members: 1, mine: { following: false, member: true } },
  ]);
  expect(await world.as(ann).lists.get({ id: open.id })).toMatchObject({ mine: { member: false } });

  const leave = (id: string) => lists.setMember({ id, personId: bob, on: false });
  // Taken out by its owner, they can be put back. Once they left, that is over.
  await world.as(ann).lists.setMember({ id: open.id, personId: bob, on: false });
  await add(ann, open.id);
  // At the same time, one of the two comes first. Either way they are out in the end.
  await Promise.allSettled([leave(open.id), add(ann, open.id), add(ann, open.id)]);
  expect(await lists.joined()).toEqual([]);
  await expect(add(ann, open.id)).rejects.toThrow("They left this list");
  await expect(add(bob, open.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  // It is about this list and what others do, not about your own.
  await add(ann, (await create(ann, { name: "Another" })).id);
  await leave(own.id);
  await add(bob, own.id);
  // Only yourself, and leaving a secret list says nothing about it.
  await expect(lists.setMember({ id: open.id, personId: ann, on: false })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(await leave(secret.id)).toEqual(await leave(newId()));
});
