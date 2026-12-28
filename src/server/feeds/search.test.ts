import { describe, expect, test } from "vite-plus/test";

import { addPeople, addPosts, follow, hoursAgo, useDatabase } from "../../../test/scene.ts";
import { findTags, listTrends, searchPosts } from "./search.ts";

const world = useDatabase();

async function find(q: string, sort: "top" | "latest" | "media" = "latest", viewer = "me") {
  const { rows } = await searchPosts(world.db, viewer, { q, sort });
  return rows.map((row) => row.key);
}

const addTags = (...tags: { tag: string; postId: string; by: string; ago?: number }[]) =>
  world.db
    .insertInto("hashtags")
    .values(
      tags.map(({ tag, postId, by, ago = 1 }) => ({
        tag: tag.toLowerCase(),
        shownAs: tag,
        postId,
        authorId: by,
        publishedAt: hoursAgo(ago),
      })),
    )
    .execute();

test("finds words, phrases, people and tags, and leaves out what has a minus", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await addPosts(
    db,
    { id: "a1", by: "ann", ago: 5, text: "The quick brown fox" },
    { id: "a2", by: "ann", ago: 4, text: "Quick, a brown bear" },
    { id: "b1", by: "bob", ago: 3, text: "A slow #Fox, now or never" },
    { id: "b2", by: "bob", ago: 2, text: "Fox again", answers: "a1" },
    { id: "w1", by: "ann", ago: -9, text: "Quick fox that waits" },
    { id: "d1", by: "ann", ago: 1, text: "Quick fox", deleted: "live" },
  );
  await addTags({ tag: "Fox", postId: "b1", by: "bob", ago: 3 });
  expect(await find("QUICK brown")).toEqual(["a2", "a1"]);
  expect(await find('"quick brown"')).toEqual(["a1"]);
  expect(await find("fox")).toEqual(["b1", "a1"]);
  expect(await find("#fox")).toEqual(["b1"]);
  expect(await find("fox -#fox")).toEqual(["a1"]);
  expect(await find("fox -slow")).toEqual(["a1"]);
  expect(await find("from:@Ann")).toEqual(["a2", "a1"]);
  expect(await find("from:ann -bear")).toEqual(["a1"]);
  expect(await find("fox -from:ann")).toEqual(["b1"]);
  expect(await find("now or never")).toEqual(["b1"]);
  expect(await find("bear OR slow")).toEqual(["b1", "a2"]);
  expect(await find("fox filter:follows")).toEqual([]);
  await follow(db, "me", "bob");
  expect(await find("fox filter:follows")).toEqual(["b1"]);
  expect(await find("filter:follows")).toEqual(["b1"]);
  expect(await find("from:nobody")).toEqual([]);
  expect(await find("waits")).toEqual([]);
});

test("finds what went out between two days, as the reader counts them", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann");
  const at = (time: string) => (Date.now() - Date.parse(time)) / 3_600_000;
  await addPosts(
    db,
    { id: "one", by: "ann", ago: at("2026-05-01T12:00Z"), text: "a fox" },
    { id: "two", by: "ann", ago: at("2026-05-02T03:00Z"), text: "a fox" }, // Still May 1 in New York.
    { id: "three", by: "ann", ago: at("2026-05-02T12:00Z"), text: "a fox" },
  );
  await addTags({ tag: "fox", postId: "two", by: "ann", ago: at("2026-05-02T03:00Z") });
  const between = async (q: string, timeZone = "UTC") =>
    (await searchPosts(db, null, { q, sort: "latest", timeZone })).rows.map((row) => row.key);
  expect(await between("since:2026-05-02")).toEqual(["three", "two"]);
  expect(await between("fox until:2026-05-02")).toEqual(["one"]);
  expect(await between("fox since:2026-05-02", "America/New_York")).toEqual(["three"]);
  expect(await between("#fox since:2026-05-01 until:2026-05-02", "America/New_York")).toEqual([
    "two",
  ]);
  // They were written 30 days before they went out.
  expect(await between("fox written:2026-04-02")).toEqual(["three", "two"]);
  expect(await between("fox written:2026-04-02", "America/New_York")).toEqual(["three"]);
  expect(await between("fox written:2026-04")).toEqual(["three", "two", "one"]);
  expect(await between("fox written:2026-05")).toEqual([]);
  // Not a day, so these are words like any other.
  for (const day of ["2026-02-30", "2026-13-01", "0000-01-01", "yesterday"])
    expect(await between(`fox since:${day}`)).toEqual([]);
});

test("accents make no difference, and languages without spaces are found by any part", async () => {
  await addPeople(world.db, "me", "ann");
  await addPosts(
    world.db,
    { id: "coffee", by: "ann", ago: 3, text: "Un café, s’il vous plaît" },
    { id: "cat", by: "ann", ago: 2, text: "帰り道で猫に会った" },
    { id: "both", by: "ann", ago: 1, text: "Ein Cafe mit einer 猫" },
  );
  expect(await find("cafe")).toEqual(["both", "coffee"]);
  expect(await find("CAFÉ -plait")).toEqual(["both"]);
  expect(await find("猫")).toEqual(["both", "cat"]);
  expect(await find("帰り道")).toEqual(["cat"]);
  expect(await find("猫 -帰り道")).toEqual(["both"]);
  expect(await find("道帰")).toEqual([]);
});

test("replies are only found by whoever asks for them", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await addPosts(
    db,
    { id: "a1", by: "ann", ago: 5, text: "fox", likes: 3 },
    { id: "a2", by: "ann", ago: 4, text: "fox", media: true },
    { id: "b1", by: "bob", ago: 3, text: "nice fox", answers: "a1" },
    { id: "a3", by: "ann", ago: 2, text: "thanks", answers: "b1" },
  );
  expect(await find("fox")).toEqual(["a2", "a1"]);
  expect(await find("fox filter:replies")).toEqual(["b1"]);
  expect(await find("to:ann")).toEqual(["b1"]);
  expect(await find("filter:replies -to:ann")).toEqual(["a3"]);
  const { rows } = await searchPosts(db, "me", { q: "to:bob", sort: "top" });
  expect(rows).toMatchObject([{ key: "a3", parent: { id: "b1" } }]);
  expect(await find("fox filter:media")).toEqual(["a2"]);
  expect(await find("fox -filter:media")).toEqual(["a1"]);
  expect(await find("fox min_faves:3")).toEqual(["a1"]);
});

test("answers any text", async () => {
  await addPeople(world.db, "me", "ann");
  await addPosts(world.db, { id: "a1", by: "ann", text: "Hello" });
  const odd = [
    "",
    " ",
    '"',
    '-"',
    "-",
    "--",
    "&|!():*<->\\'",
    "' OR 1=1 --",
    "a:*b",
    "%_\\",
    "#",
    "-#",
    "#\0",
    "from:",
    "from:%",
    "a\0b",
    "\uD800",
    "🤡",
    "猫",
    "!!!!",
    '"'.repeat(200),
    "(".repeat(200),
    "-a ".repeat(66),
  ];
  for (const q of odd)
    for (const sort of ["top", "latest", "media"] as const)
      await expect(find(q, sort)).resolves.toBeInstanceOf(Array);
});

test("top weighs likes against age, media has only posts with a photo or video", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann");
  await addPosts(
    db,
    { id: "new", by: "ann", text: "fox", ago: 1 },
    { id: "liked", by: "ann", text: "fox", ago: 24 * 50, likes: 3, media: true },
    { id: "old", by: "ann", text: "fox", ago: 24 * 100, likes: 3 },
  );
  expect(await find("fox", "top")).toEqual(["liked", "new", "old"]);
  expect(await find("fox", "latest")).toEqual(["new", "liked", "old"]);
  expect(await find("fox", "media")).toEqual(["liked"]);
});

test("a block hides posts both ways, a mute does not", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob", "cat");
  await addPosts(
    db,
    { id: "a1", by: "ann", text: "fox" },
    { id: "a2", by: "ann" },
    { id: "b1", by: "bob", text: "fox" },
    { id: "b2", by: "bob" },
    { id: "c1", by: "cat", text: "fox" },
    { id: "c2", by: "cat" },
  );
  await db
    .insertInto("blocks")
    .values([
      { blockerId: "me", blockedId: "ann" },
      { blockerId: "bob", blockedId: "me" },
    ])
    .execute();
  await db.insertInto("mutes").values({ muterId: "me", mutedId: "cat" }).execute();
  await addTags(
    { tag: "a", postId: "a1", by: "ann" },
    { tag: "a", postId: "a2", by: "ann" },
    { tag: "b", postId: "b1", by: "bob" },
    { tag: "b", postId: "b2", by: "bob" },
    { tag: "c", postId: "c1", by: "cat" },
    { tag: "c", postId: "c2", by: "cat" },
  );
  for (const sort of ["top", "latest"] as const) expect(await find("fox", sort)).toEqual(["c1"]);
  expect(await listTrends(db, "me")).toEqual([{ tag: "c", posts: 2 }]);
  expect(await listTrends(db, null)).toHaveLength(3);
});

describe("pages", () => {
  test.each(["fox", "#fox"])("of %s neither repeat nor skip posts that share a time", async (q) => {
    const { db } = world;
    await addPeople(db, "ann");
    const ids = Array.from({ length: 45 }, (_, index) => `p${String(index).padStart(2, "0")}`);
    await addPosts(
      db,
      ...ids.map((id, index) => ({ id, by: "ann", text: "fox", likes: index % 3 })),
    );
    await addTags(...ids.map((postId) => ({ tag: "fox", postId, by: "ann" })));
    await db
      .updateTable("posts")
      .set({ publishedAt: hoursAgo(5) })
      .execute();
    await db
      .updateTable("hashtags")
      .set({ publishedAt: hoursAgo(5) })
      .execute();
    for (const sort of ["top", "latest"] as const) {
      const seen: string[] = [];
      let cursor: string | null | undefined;
      do {
        const page = await searchPosts(db, null, { q, sort, cursor: cursor ?? undefined });
        seen.push(...page.rows.map((row) => row.key));
        cursor = page.next;
      } while (cursor);
      expect(seen.toSorted()).toEqual(ids);
    }
  });
});

test("trends are the tags that the most different people used this week", async () => {
  const { db } = world;
  await addPeople(db, "ann", "bob", "cat");
  await addPosts(db, ...["1", "2", "3", "4", "5", "6"].map((id) => ({ id, by: "ann" })));
  await addTags(
    { tag: "loud", postId: "1", by: "ann" },
    { tag: "loud", postId: "2", by: "ann" },
    { tag: "loud", postId: "3", by: "ann" },
    { tag: "Fox", postId: "4", by: "bob" },
    { tag: "fox", postId: "5", by: "cat" },
    { tag: "fox", postId: "6", by: "cat" },
    { tag: "past", postId: "1", by: "ann", ago: 24 * 8 },
    { tag: "past", postId: "2", by: "bob", ago: 24 * 8 },
    { tag: "past", postId: "3", by: "cat", ago: 24 * 8 },
    { tag: "alone", postId: "1", by: "ann" },
  );
  expect(await listTrends(db, null)).toEqual([
    { tag: "fox", posts: 3 },
    { tag: "loud", posts: 3 },
  ]);
  expect(await findTags(db, null, "#FO")).toEqual([{ tag: "fox", posts: 3 }]);
  expect(await findTags(db, null, "ox")).toEqual([]);
  expect(await findTags(db, null, "%")).toEqual([]);
});
