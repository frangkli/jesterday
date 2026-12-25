import { expect, test } from "vite-plus/test";

import { addPeople, follow, useDatabase } from "../../../test/scene.ts";
import { findPeople, searchPeople, suggestPeople } from "./find.ts";
import { listConnections, loadProfile } from "./profile.ts";

const world = useDatabase();
const ids = (people: { id: string }[]) => people.map((person) => person.id);

const block = (blockerId: string, blockedId: string) =>
  world.db.insertInto("blocks").values({ blockerId, blockedId }).execute();

async function rename(id: string, name: string, followers = 0) {
  await world.db.updateTable("users").set({ name, followers }).where("id", "=", id).execute();
}

test("finds a word that starts like that, then what is spelled a little differently", async () => {
  const { db } = world;
  await addPeople(db, "me", "marta", "mark_x", "zed", "samartin", "olga", "anne", "mara");
  await rename("zed", "Zed Marsh", 50);
  await rename("samartin", "Sam", 900);
  await rename("anne", "Ánne Márquez");
  await follow(db, "me", "marta");
  // You follow the first. Then by followers.
  expect(ids(await findPeople(db, "me", "@mar")).slice(0, 5)).toEqual([
    "marta",
    "zed",
    "anne",
    "mara",
    "mark_x",
  ]);
  expect(ids(await findPeople(db, "me", "MARSH"))[0]).toBe("zed");
  expect(ids(await findPeople(db, "me", "mark_"))[0]).toBe("mark_x");
  expect(ids(await findPeople(db, "me", "martha"))).toContain("marta");
  expect(ids((await searchPeople(db, "me", { q: "martha", match: "exact" })).items)).toEqual([]);
  expect(ids((await searchPeople(db, "me", { q: "ÀNNE", match: "exact" })).items)).toEqual([
    "anne",
  ]);
  expect(ids(await findPeople(db, "me", "%"))).toEqual([]);
  expect(ids(await findPeople(db, "me", ""))).toEqual(["marta"]);
  for (const odd of ["\0", "\\", "_", "'", "@", "@@", "🤡", "a\0"])
    await expect(findPeople(db, "me", odd)).resolves.toBeInstanceOf(Array);

  await block("marta", "me");
  await block("me", "zed");
  expect(ids(await findPeople(db, "me", "mar")).slice(0, 2)).toEqual(["anne", "mara"]);
  expect(ids(await findPeople(db, "me", "mar"))).not.toContain("marta");
});

test("search pages through everyone once", async () => {
  const { db } = world;
  const many = Array.from({ length: 65 }, (_, index) => `ann${String(index).padStart(2, "0")}`);
  await addPeople(db, ...many);
  const seen: string[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await searchPeople(db, null, { q: "ann", cursor: cursor ?? undefined });
    seen.push(...ids(page.items));
    cursor = page.next;
  } while (cursor);
  expect(seen).toEqual(many);
});

test("suggests friends of friends, then popular people, and nobody you know or avoid", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal");
  await follow(db, "me", "ann", "bob");
  await follow(db, "ann", "bob", "cat", "dan", "fay", "gus", "me");
  await follow(db, "bob", "dan", "fay", "gus");
  await rename("eve", "Eve", 500);
  await rename("hal", "Hal", 9);
  await block("me", "fay");
  await db.insertInto("mutes").values({ muterId: "me", mutedId: "gus" }).execute();
  expect(ids(await suggestPeople(db, "me"))).toEqual(["dan", "cat", "eve", "hal"]);
  expect(ids(await suggestPeople(db, null))[0]).toBe("eve");
});

test("followers, following and those you know", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob", "cat", "dan");
  await follow(db, "me", "bob", "cat");
  await follow(db, "bob", "ann");
  await follow(db, "cat", "ann");
  await follow(db, "dan", "ann");
  await follow(db, "ann", "dan");
  const read = async (viewer: string | null, what: "followers" | "following" | "known") =>
    ids((await listConnections(db, viewer, "ann", what)).items).toSorted();
  expect(await read("me", "followers")).toEqual(["bob", "cat", "dan"]);
  expect(await read("me", "following")).toEqual(["dan"]);
  expect(await read("me", "known")).toEqual(["bob", "cat"]);
  expect(await read(null, "known")).toEqual([]);
  expect((await loadProfile(db, "me", "ann")).known).toMatchObject({ total: 2 });
  expect((await loadProfile(db, "ann", "ann")).known).toEqual({ people: [], total: 0 });

  await block("dan", "me");
  expect(await read("me", "followers")).toEqual(["bob", "cat"]);
  await block("ann", "me");
  expect(await read("me", "followers")).toEqual([]);
  // The profile itself still answers, and says why.
  expect((await loadProfile(db, "me", "ann")).relation).toMatchObject({ blockedBy: true });
});
