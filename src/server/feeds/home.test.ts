import { describe, expect, test } from "vite-plus/test";

import type { FeedRow } from "#/shared/contract.ts";

import { addPeople, addPosts, follow, hoursAgo, useDatabase } from "../../../test/scene.ts";
import { countFresh, loadHomeFeed } from "./home.ts";

const world = useDatabase();

/** A feed as short text, such as `bob: p1` for a repost and `- ann post 2` for a note. */
const draw = (rows: FeedRow[]) =>
  rows.map((row) => {
    if (row.kind === "deleted")
      return `- ${row.author.id} ${row.what} ${row.count}${row.wasLive ? " live" : ""}`;
    const by = row.repostedBy ? `${row.repostedBy.id}: ` : "";
    return `${by}${row.post.id}${row.reply ? ` + ${row.reply.id}` : ""}`;
  });

async function read(viewer: string | null, name = "following") {
  return draw((await loadHomeFeed(world.db, viewer, name)).rows);
}

async function readAll(viewer: string | null, name: string) {
  const pages: string[][] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof loadHomeFeed>> = await loadHomeFeed(
      world.db,
      viewer,
      name,
      { cursor: cursor ?? undefined },
    );
    pages.push(page.rows.map((row) => row.key));
    cursor = page.next;
  } while (cursor);
  return pages;
}

async function makeList(id: string, ...members: string[]) {
  await world.db.insertInto("lists").values({ id, ownerId: "me", name: id }).execute();
  await world.db
    .insertInto("listMembers")
    .values(members.map((userId) => ({ listId: id, userId })))
    .execute();
}

const EVERY = ["following", "for-you", "list:l1"];

test("following has your people and yourself, the newest first, and never a reply of its own", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await follow(db, "me", "ann");
  await addPosts(
    db,
    { id: "a1", by: "ann", ago: 3 },
    { id: "b1", by: "bob", ago: 2 },
    { id: "m1", by: "me", ago: 1 },
    { id: "r1", by: "ann", answers: "b1", ago: 0 },
  );
  expect(await read("me")).toEqual(["m1", "a1"]);
  expect(await read("me", "for-you")).toEqual(["m1", "a1", "b1"]);
  expect(await read(null, "following")).toEqual(["m1", "b1", "a1"]);
});

test("what waits is in nobody's feed, not even its author's", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann");
  await follow(db, "me", "ann");
  await makeList("l1", "ann", "me");
  await addPosts(
    db,
    { id: "a1", by: "ann" },
    { id: "a2", by: "ann", ago: -5 },
    { id: "a3", by: "ann", ago: -5, deleted: "waiting" },
    { id: "a4", by: "ann", ago: -5, reposts: "a1" },
    { id: "m1", by: "me", ago: -5 },
  );
  for (const name of EVERY) {
    expect(await read("me", name)).toEqual(["a1"]);
    expect(await countFresh(db, "me", name, hoursAgo(10))).toMatchObject({ count: 1 });
  }
});

describe("one row per post", () => {
  test("the newest repost by someone you follow wins", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann", "bob", "cat", "eve");
    await follow(db, "me", "ann", "bob", "cat");
    await makeList("l1", "ann", "bob", "cat");
    await addPosts(
      db,
      { id: "a1", by: "ann", ago: 9 },
      { id: "e1", by: "eve", ago: 8 },
      { id: "a2", by: "ann", ago: 7 },
      { id: "r1", by: "bob", reposts: "a1", ago: 6 },
      { id: "r2", by: "cat", reposts: "a1", ago: 5 },
      { id: "r3", by: "eve", reposts: "a1", ago: 4 },
      { id: "r4", by: "cat", reposts: "e1", ago: 3, deleted: "live" },
    );
    for (const name of EVERY.filter((feed) => feed !== "for-you"))
      expect(await read("me", name)).toEqual(["- cat repost 1 live", "cat: a1", "a2"]);
    expect(await read("me", "for-you")).toEqual(["- cat repost 1 live", "cat: a1", "a2", "e1"]);
  });

  test("a repost does not move a post that already stands higher", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann", "bob");
    await addPosts(
      db,
      { id: "a1", by: "ann", ago: 9, likes: 100 },
      { id: "a2", by: "ann", ago: 2 },
      { id: "r1", by: "bob", reposts: "a1", ago: 1 },
    );
    expect(await read("me", "for-you")).toEqual(["a1", "a2"]);
  });
});

test("nothing of people you blocked or muted, or who blocked you", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob", "cat", "dan");
  await follow(db, "me", "ann", "bob", "cat", "dan");
  await makeList("l1", "ann", "bob", "cat", "dan");
  await db
    .insertInto("blocks")
    .values([
      { blockerId: "me", blockedId: "ann" },
      { blockerId: "bob", blockedId: "me" },
    ])
    .execute();
  await db.insertInto("mutes").values({ muterId: "me", mutedId: "cat" }).execute();
  await addPosts(
    db,
    { id: "d1", by: "dan", ago: 9 },
    { id: "a1", by: "ann", ago: 8, likes: 9 },
    { id: "b1", by: "bob", ago: 8, likes: 9 },
    { id: "c1", by: "cat", ago: 8, likes: 9 },
    { id: "c2", by: "cat", ago: 7, deleted: "waiting" },
    // Their posts through a friend, and a friend's post through them.
    { id: "r1", by: "dan", reposts: "a1", ago: 6 },
    { id: "r2", by: "dan", reposts: "b1", ago: 5 },
    { id: "r3", by: "dan", reposts: "c1", ago: 4 },
    { id: "r4", by: "cat", reposts: "d1", ago: 3 },
  );
  for (const name of EVERY) {
    expect(await read("me", name)).toEqual(["d1"]);
    expect((await countFresh(db, "me", name, hoursAgo(20))).count).toBe(1);
  }
  // A mute works one way, and nobody else is concerned.
  expect(await read("cat", "for-you")).toHaveLength(5);
});

test("nothing with a muted word or that you hid, in itself, a repost or a quote", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await follow(db, "me", "ann", "bob");
  await makeList("l1", "ann", "bob", "me");
  await db
    .insertInto("mutedWords")
    .values(["art", "🤡", "no way", "#c++"].map((word) => ({ userId: "me", word })))
    .execute();
  await addPosts(
    db,
    { id: "a1", by: "ann", ago: 20, text: "Modern Art!" },
    { id: "a2", by: "ann", ago: 19, text: "Look:🤡🤡" },
    { id: "a3", by: "ann", ago: 18, text: "No\n way" },
    { id: "a4", by: "ann", ago: 17, text: "Start the party" },
    { id: "a5", by: "ann", ago: 16, text: "I love #c++" },
    { id: "a6", by: "ann", ago: 15, text: "Hidden" },
    { id: "r1", by: "bob", ago: 14, reposts: "a1" },
    { id: "r2", by: "bob", ago: 13, reposts: "a6" },
    { id: "b1", by: "bob", ago: 12, quotes: "a1", text: "See this" },
    { id: "m1", by: "me", ago: 11, text: "My own art" },
  );
  await db.insertInto("hiddenPosts").values({ userId: "me", postId: "a6" }).execute();
  for (const name of EVERY) expect(await read("me", name)).toEqual(["m1", "a4"]);
  expect(await read("bob", "following")).toHaveLength(3);
});

describe("deletion notes", () => {
  test("several by one person due the same day share the row of the newest", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann", "bob");
    await follow(db, "me", "ann", "bob");
    await makeList("l1", "ann", "bob");
    const noon = new Date();
    noon.setUTCHours(12, 0, 0, 0);
    noon.setUTCDate(noon.getUTCDate() - 2);
    const at = (hour: number) => (Date.now() - noon.getTime()) / 3_600_000 - hour;
    await addPosts(
      db,
      { id: "a1", by: "ann", ago: at(-20), deleted: "waiting" }, // The day before.
      { id: "a2", by: "ann", ago: at(-3), deleted: "waiting" },
      { id: "b1", by: "bob", ago: at(-2), deleted: "waiting" },
      { id: "a3", by: "ann", ago: at(-1), deleted: "live" },
      { id: "b2", by: "bob", ago: at(0) },
      { id: "a4", by: "ann", ago: at(1), reposts: "b2", deleted: "waiting" },
      { id: "a5", by: "ann", ago: at(2), deleted: "waiting" },
      { id: "a6", by: "ann", ago: at(3), answers: "b2", deleted: "live" },
    );
    for (const name of EVERY)
      expect(await read("me", name)).toEqual([
        "- ann post 2",
        "- ann repost 1",
        "b2",
        "- ann post 1 live",
        "- bob post 1",
        "- ann post 1",
      ]);
    expect((await countFresh(db, "me", "following", hoursAgo(99))).count).toBe(1);
  });

  test("stand below posts with likes in for-you", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann", "bob", "cat");
    await addPosts(
      db,
      { id: "a1", by: "ann", ago: 6, likes: 7 },
      { id: "b1", by: "bob", ago: 2, deleted: "waiting" },
      { id: "c1", by: "cat", ago: 3 },
    );
    expect(await read("me", "for-you")).toEqual(["a1", "- bob post 1", "c1"]);
  });
});

test("for-you puts likes and people you follow first, then time", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob", "cat");
  await follow(db, "me", "cat");
  await addPosts(
    db,
    { id: "old", by: "ann", ago: 24 * 30, likes: 300 },
    { id: "loved", by: "ann", ago: 14, likes: 255 },
    { id: "liked", by: "bob", ago: 8, likes: 3 },
    { id: "friend", by: "cat", ago: 8 },
    { id: "new", by: "bob", ago: 3 },
  );
  expect(await read("me", "for-you")).toEqual(["loved", "new", "friend", "liked", "old"]);
  expect(await read(null, "for-you")).toEqual(["loved", "new", "liked", "friend", "old"]);
});

test("your own post is on top of for-you on the day it goes out", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann");
  await addPosts(
    db,
    { id: "yesterday", by: "me", ago: 30 },
    { id: "mine", by: "me", ago: 9 },
    { id: "loved", by: "ann", ago: 1, likes: 255 },
    { id: "again", by: "me", reposts: "new", ago: 5 },
    { id: "new", by: "ann", ago: 6 },
    { id: "note", by: "me", ago: 0, deleted: "live" },
  );
  expect(await read("me", "for-you")).toEqual([
    "mine",
    "loved",
    "- me post 1 live",
    "me: new",
    "yesterday",
  ]);
});

test("what was counted as new comes first, and the rest keeps its order", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await follow(db, "me", "bob");
  await addPosts(
    db,
    { id: "loved", by: "ann", ago: 9, likes: 255 },
    { id: "liked", by: "ann", ago: 8, likes: 15 },
    { id: "plain", by: "ann", ago: 7 },
  );
  const { asOf } = await loadHomeFeed(db, "me", "for-you");
  await addPosts(
    db,
    { id: "note", by: "bob", deleted: "waiting", ago: 3 },
    { id: "first", by: "bob", ago: 2 },
    { id: "second", by: "ann", ago: 1 },
  );
  const since = new Date(asOf);
  expect(await countFresh(db, "me", "for-you", since)).toMatchObject({ count: 2 });
  const { rows } = await loadHomeFeed(db, "me", "for-you", { since });
  expect(draw(rows)).toEqual(["second", "first", "loved", "- bob post 1", "liked", "plain"]);
  expect(await read("me", "for-you")).toEqual([
    "loved",
    "first",
    "- bob post 1",
    "second",
    "liked",
    "plain",
  ]);
});

describe("a reply under a post", () => {
  test("comes from its author or someone you follow, and others liked it", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann", "bob", "eve");
    await follow(db, "me", "ann", "bob");
    await addPosts(
      db,
      { id: "a1", by: "ann", ago: 9 },
      { id: "e1", by: "eve", answers: "a1", likes: 90 },
      { id: "b1", by: "bob", answers: "a1", likes: 4 },
      { id: "b2", by: "bob", answers: "a1", likes: 3 },
      { id: "a2", by: "ann", ago: 10 },
      { id: "b3", by: "bob", answers: "a2", likes: 1 },
      { id: "a3", by: "ann", ago: 11 },
      { id: "a4", by: "ann", answers: "a3", likes: 2 },
      { id: "a5", by: "ann", ago: 12 },
      { id: "b4", by: "bob", answers: "a5", likes: 5, deleted: "live" },
    );
    expect(await read("me")).toEqual(["a1 + b1", "a2", "a3 + a4", "a5"]);
    expect(await read(null)).toEqual(["a1", "a2", "a3 + a4", "a5"]);
  });

  test("is not by someone you muted or blocked, and has no muted word", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann", "bob");
    await follow(db, "me", "ann", "bob");
    await addPosts(
      db,
      { id: "a1", by: "ann", ago: 9 },
      { id: "b1", by: "bob", answers: "a1", likes: 4, text: "art" },
    );
    await db.insertInto("mutedWords").values({ userId: "me", word: "art" }).execute();
    expect(await read("me")).toEqual(["a1"]);
    await db.deleteFrom("mutedWords").execute();
    expect(await read("me")).toEqual(["a1 + b1"]);
    await db.insertInto("mutes").values({ muterId: "me", mutedId: "bob" }).execute();
    expect(await read("me")).toEqual(["a1"]);
  });
});

test("pages neither repeat nor skip rows that share a time", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await follow(db, "me", "ann", "bob");
  await makeList("l1", "ann", "bob");
  const ids = Array.from({ length: 65 }, (_, index) => `p${String(index).padStart(2, "0")}`);
  // Every fifth is hidden, so full pages have to look further.
  await addPosts(db, ...ids.map((id, index) => ({ id, by: index % 2 ? "ann" : "bob", ago: 5 })));
  const hidden = ids.filter((_, index) => index % 5 === 0);
  await db
    .insertInto("hiddenPosts")
    .values(hidden.map((postId) => ({ userId: "me", postId })))
    .execute();
  // `addPosts` reads the clock for each, so give them the same time.
  await db
    .updateTable("posts")
    .set({ publishedAt: hoursAgo(5) })
    .execute();
  for (const name of EVERY) {
    const pages = await readAll("me", name);
    expect(pages.map((page) => page.length)).toEqual([20, 20, 12]);
    expect(pages.flat().toSorted()).toEqual(ids.filter((id) => !hidden.includes(id)));
  }
});

test("finds quiet people behind thousands of posts by others", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob", "eve");
  await follow(db, "me", "ann", "bob");
  await addPosts(
    db,
    ...Array.from({ length: 2100 }, (_, index) => ({ id: `e${index}`, by: "eve", ago: index / 9 })),
  );
  const quiet = Array.from({ length: 50 }, (_, index) => `p${index}`);
  await addPosts(
    db,
    { id: "a1", by: "ann", ago: 0 },
    ...quiet.map((id, index) => ({ id, by: index % 3 ? "ann" : "bob", ago: 300 + index })),
    { id: "r1", by: "bob", ago: 299, reposts: "p7" },
  );
  const pages = await readAll("me", "following");
  expect(pages.map((page) => page.length)).toEqual([20, 20, 11]);
  expect(pages.flat()).toEqual(["a1", "p7", ...quiet.filter((id) => id !== "p7")]);
});

test("what goes out while you read waits above, and is counted", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await follow(db, "me", "ann", "bob");
  await makeList("l1", "ann", "bob");
  await addPosts(
    db,
    ...Array.from({ length: 30 }, (_, index) => ({ id: `p${index}`, by: "ann", ago: 50 + index })),
  );
  for (const name of EVERY) {
    await db.deleteFrom("posts").where("publishedAt", ">", hoursAgo(40)).execute();
    const first = await loadHomeFeed(db, "me", name);
    expect(await countFresh(db, "me", name, new Date(first.asOf))).toEqual({
      count: 0,
      people: [],
    });
    await addPosts(
      db,
      { id: "new", by: "ann", ago: 2 },
      { id: "again", by: "bob", reposts: "p25", ago: 1 },
      { id: "note", by: "bob", deleted: "waiting", ago: 0 },
    );
    const second = await loadHomeFeed(db, "me", name, { cursor: first.next! });
    expect(second.asOf).toBe(first.asOf);
    expect([...first.rows, ...second.rows].map((row) => row.key)).toEqual(
      Array.from({ length: 30 }, (_, index) => `p${index}`),
    );
    expect(await countFresh(db, "me", name, new Date(first.asOf))).toMatchObject({
      count: 2,
      people: [{ id: "bob" }, { id: "ann" }],
    });
  }
});

test("pages agree with the rules spelled out, for many posts, reposts and notes", async () => {
  const { db } = world;
  const others = ["p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7"];
  await addPeople(db, "me", ...others);
  await follow(db, "me", "p0", "p1", "p2", "p3");
  await db.insertInto("mutes").values({ muterId: "me", mutedId: "p3" }).execute();
  await db.insertInto("blocks").values({ blockerId: "p4", blockedId: "me" }).execute();

  // The same numbers every time. Few different hours, so that many places are shared.
  let state = 7;
  const pick = (below: number) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
  const events = Array.from({ length: 300 }, (_, index) => {
    const of = `e${String(pick(index)).padStart(3, "0")}`;
    return {
      id: `e${String(index).padStart(3, "0")}`,
      by: ["me", ...others][pick(9)]!,
      at: hoursAgo(0).getTime() - 60_000 - pick(200) * 3_600_000,
      likes: pick(3) ? 0 : pick(40),
      deleted: pick(8) ? undefined : pick(2) ? ("live" as const) : ("waiting" as const),
      of: index > 20 && !pick(3) ? of : undefined,
    };
  });
  const byId = new Map(events.map((event) => [event.id, event]));
  // Only posts can be reposted, by each person once.
  const known = new Set<string>();
  for (const event of events) {
    const repeats = event.of && (byId.get(event.of)!.of || known.has(event.by + event.of));
    if (repeats) event.of = undefined;
    if (event.of) known.add(event.by + event.of);
    if (event.of || event.deleted) event.likes = 0;
    if (event.of) event.at = Math.max(event.at, byId.get(event.of)!.at + 3_600_000 * (1 + pick(9)));
  }
  const now = Date.now();
  await addPosts(
    db,
    ...events.map(({ of, at, ...event }) => ({
      ...event,
      ago: (now - at) / 3_600_000,
      ...(of ? { reposts: of } : {}),
    })),
  );
  for (const { id, at } of events)
    await db
      .updateTable("posts")
      .set({ dueAt: new Date(at), publishedAt: new Date(at) })
      .where("id", "=", id)
      .execute();

  type Event = (typeof events)[number];
  const close = new Set(["me", "p0", "p1", "p2", "p3"]);
  const avoided = new Set(["p3", "p4"]);
  const expected = (inFeed: (by: string) => boolean, rank: (event: Event) => number) => {
    const best = new Map<string, Event>();
    for (const event of events) {
      const post = byId.get(event.of ?? event.id)!;
      if (avoided.has(event.by) || !inFeed(event.by)) continue;
      if (!event.deleted && (post.deleted || avoided.has(post.by))) continue;
      const day = new Date(event.at).toISOString().slice(0, 10);
      const place = event.deleted
        ? ["note", event.by, event.of ? "repost" : "post", event.deleted, day].join()
        : post.id;
      const rival = best.get(place);
      const wins =
        !rival || [rank(event) - rank(rival), event.id > rival.id ? 1 : -1].find(Boolean)! > 0;
      if (wins) best.set(place, event);
    }
    return [...best.values()]
      .toSorted((a, b) => rank(b) - rank(a) || (a.id < b.id ? 1 : -1))
      .map((event) =>
        event.deleted ? `- ${event.by} ${event.of ? "repost" : "post"}` : (event.of ?? event.id),
      );
  };
  const readOn = async (name: string) => {
    const rows: FeedRow[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof loadHomeFeed>> = await loadHomeFeed(db, "me", name, {
        cursor: cursor ?? undefined,
      });
      rows.push(...page.rows);
      cursor = page.next;
    } while (cursor);
    return rows.map((row) =>
      row.kind === "deleted" ? `- ${row.author.id} ${row.what}` : row.post.id,
    );
  };
  expect(await readOn("following")).toEqual(
    expected(
      (by) => close.has(by),
      (event) => event.at,
    ),
  );
  const push = ({ by, of, deleted }: Event) => {
    if (by === "me" && !of && !deleted) return 24;
    return close.has(by) ? 4 : 0;
  };
  const heat = (event: Event) =>
    event.at + 3_600_000 * (1.5 * Math.floor(Math.log2(1 + event.likes)) + push(event));
  const forYou = await readOn("for-you");
  expect(forYou).toEqual(expected(() => true, heat));
  expect(forYou.length).toBeGreaterThan(100);
});
