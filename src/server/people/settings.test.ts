import { expect, test } from "vite-plus/test";

import { addPeople, useDatabase } from "../../../test/scene.ts";
import { blockedPeople, mutedPeople, mutedWords, setMutedWord } from "./settings.ts";

const world = useDatabase();

test("pages of people neither repeat nor skip those muted at the same moment", async () => {
  const { db } = world;
  const others = Array.from({ length: 65 }, (_, index) => `p${String(index).padStart(2, "0")}`);
  await addPeople(db, "ann", ...others);
  // One statement, so all of them have the same time.
  await db
    .insertInto("mutes")
    .values(others.map((mutedId) => ({ muterId: "ann", mutedId })))
    .execute();
  await db.insertInto("blocks").values({ blockerId: "p01", blockedId: "ann" }).execute();

  const seen: string[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await mutedPeople(db, "ann", cursor ?? undefined);
    seen.push(...page.items.map((person) => person.handle));
    cursor = page.next;
  } while (cursor);
  expect(seen.toSorted()).toEqual(others);
  expect((await blockedPeople(db, "ann")).items).toEqual([]);
  expect((await blockedPeople(db, "p01")).items).toMatchObject([
    { handle: "ann", relation: { blocking: true } },
  ]);
});

test("a muted word is kept once, whatever its capitals", async () => {
  const { db } = world;
  await addPeople(db, "ann", "bob");
  await setMutedWord(db, "ann", "Spoilers", true);
  expect(await setMutedWord(db, "ann", "spoilers", true)).toEqual(["spoilers"]);
  expect(await mutedWords(db, "bob")).toEqual([]);
  expect(await setMutedWord(db, "ann", "SPOILERS", false)).toEqual([]);
});
