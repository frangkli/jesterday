import { sql } from "kysely";
import { expect, test } from "vite-plus/test";

import type { Notification } from "#/shared/contract.ts";

import { addPeople, addPosts, useDatabase } from "../../../test/scene.ts";
import { countNew, countUnread, listNotifications, markSeen } from "./notifications.ts";

const world = useDatabase();

interface Told {
  kind: Notification["kind"];
  by?: string;
  post?: string;
  /** Days ago, at noon. Later ones come later in the day. */
  day?: number;
}

let count = 0;
/** For `me`, in the order given. */
async function tell(...notices: Told[]) {
  await world.db
    .insertInto("notifications")
    .values(
      notices.map(({ kind, by, post, day = 1 }) => {
        count++;
        return {
          id: `n${String(count).padStart(6, "0")}`,
          userId: "me",
          kind,
          actorId: by ?? null,
          postId: post ?? null,
          createdAt: sql<Date>`date_trunc('day', now(), 'UTC') - make_interval(days => ${day}, hours => -12, secs => ${-count % 3600})`,
        };
      }),
    )
    .execute();
}

const draw = (items: Notification[]) =>
  items.map(({ kind, people, total, post }) =>
    [
      kind,
      post?.id,
      people.map((person) => person.id).join("+"),
      total > people.length ? total : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
const read = async (tab: "all" | "mentions" = "all") =>
  draw((await listNotifications(world.db, "me", tab)).items);

async function setUp() {
  await addPeople(world.db, "me", "ann", "bob", "cat");
  await world.db
    .updateTable("users")
    .set({ notificationsSeenAt: new Date(0) })
    .execute();
  await addPosts(
    world.db,
    { id: "m1", by: "me", ago: 200 },
    { id: "m2", by: "me", ago: 200 },
    { id: "a1", by: "ann", ago: 100, answers: "m1", text: "Look, art" },
    { id: "b1", by: "bob", ago: 100, quotes: "m1" },
  );
}

test("groups likes and reposts of one post and new followers, by day", async () => {
  await setUp();
  await tell(
    { kind: "like", by: "cat", post: "m1", day: 3 },
    { kind: "like", by: "ann", post: "m1" },
    { kind: "follow", by: "ann" },
    { kind: "reply", by: "ann", post: "a1" },
    { kind: "like", by: "bob", post: "m2" },
    { kind: "repost", by: "ann", post: "m1" },
    { kind: "follow", by: "bob" },
    { kind: "quote", by: "bob", post: "b1" },
    { kind: "published", post: "m1" },
    { kind: "repost", by: "bob", post: "m1" },
    { kind: "like", by: "bob", post: "m1" },
  );
  expect(await read()).toEqual([
    "like m1 bob+ann",
    "repost m1 bob+ann",
    "published m1",
    "quote b1 bob",
    "follow bob+ann",
    "like m2 bob",
    "reply a1 ann",
    "like m1 cat",
  ]);
  expect(await read("mentions")).toEqual(["quote b1 bob", "reply a1 ann"]);
  expect(await countUnread(world.db, "me")).toBe(8);
});

test("a day is one where the reader is", async () => {
  await setUp();
  await tell(
    { kind: "like", by: "ann", post: "m1", day: 2 },
    { kind: "like", by: "bob", post: "m1", day: 2 },
  );
  // Around midnight in UTC, which is the afternoon in Los Angeles.
  await sql`UPDATE notifications SET created_at = date_trunc('day', created_at, 'UTC')
    + CASE actor_id WHEN 'ann' THEN -1 ELSE 1 END * interval '1 hour'`.execute(world.db);
  const timeZone = "America/Los_Angeles";
  expect(await read()).toEqual(["like m1 bob", "like m1 ann"]);
  expect(await countUnread(world.db, "me")).toBe(2);
  const { items } = await listNotifications(world.db, "me", "all", { timeZone });
  expect(draw(items)).toEqual(["like m1 bob+ann"]);
  expect(await countUnread(world.db, "me", timeZone)).toBe(1);
});

test("counts what came after the list that is open, and says from whom", async () => {
  await setUp();
  const fresh = (tab: "all" | "mentions", asOf: string) =>
    countNew(world.db, "me", { tab, since: new Date(asOf) });
  const empty = await listNotifications(world.db, "me", "all");
  await tell(
    { kind: "like", by: "ann", post: "m1", day: 2 },
    { kind: "follow", by: "cat", day: 2 },
  );
  expect(await fresh("all", empty.asOf)).toMatchObject({
    count: 2,
    people: [{ id: "cat" }, { id: "ann" }],
  });

  const { asOf } = await listNotifications(world.db, "me", "all");
  expect(await fresh("all", asOf)).toEqual({ count: 0, people: [] });
  // Two likes are one notification, and what time did has no face.
  await tell(
    { kind: "like", by: "bob", post: "m1" },
    { kind: "like", by: "cat", post: "m1" },
    { kind: "reply", by: "ann", post: "a1" },
    { kind: "published", post: "m2" },
  );
  expect(await fresh("all", asOf)).toMatchObject({
    count: 3,
    people: [{ id: "ann" }, { id: "cat" }, { id: "bob" }],
  });
  expect(await fresh("mentions", asOf)).toMatchObject({ count: 1, people: [{ id: "ann" }] });
  // It is a question about this list. What was seen elsewhere makes no difference.
  await markSeen(world.db, "me");
  expect((await fresh("all", asOf)).count).toBe(3);
});

test("shows eight faces and counts everyone", async () => {
  await setUp();
  const fans = Array.from({ length: 12 }, (_, index) => `fan${index}`);
  await addPeople(world.db, ...fans);
  await tell(...fans.map((by): Told => ({ kind: "like", by, post: "m1" })));
  expect(await read()).toEqual(["like m1 fan11+fan10+fan9+fan8+fan7+fan6+fan5+fan4 12"]);
});

test("unread until seen, and new ones after that", async () => {
  await setUp();
  await tell({ kind: "follow", by: "ann" });
  const unread = async () =>
    (await listNotifications(world.db, "me", "all")).items.map((item) => item.unread);
  expect(await unread()).toEqual([true]);
  await markSeen(world.db, "me");
  expect(await unread()).toEqual([false]);
  expect(await countUnread(world.db, "me")).toBe(0);
  await tell({ kind: "like", by: "bob", post: "m1", day: -1 });
  expect(await unread()).toEqual([true, false]);
  expect(await countUnread(world.db, "me")).toBe(1);
});

test("forgets what someone blocked, muted, hid behind a word or deleted since", async () => {
  const { db } = world;
  await setUp();
  await tell(
    { kind: "like", by: "ann", post: "m2" },
    { kind: "like", by: "bob", post: "m2" },
    { kind: "quote", by: "bob", post: "b1" },
    { kind: "reply", by: "ann", post: "a1" },
  );
  expect(await read()).toEqual(["reply a1 ann", "quote b1 bob", "like m2 bob+ann"]);

  await db.insertInto("mutes").values({ muterId: "me", mutedId: "bob" }).execute();
  expect(await read()).toEqual(["reply a1 ann", "like m2 ann"]);
  expect(await countUnread(db, "me")).toBe(2);
  await db.deleteFrom("mutes").execute();

  await db.insertInto("blocks").values({ blockerId: "ann", blockedId: "me" }).execute();
  expect(await read()).toEqual(["quote b1 bob", "like m2 bob"]);
  await db.deleteFrom("blocks").execute();

  await db.insertInto("mutedWords").values({ userId: "me", word: "art" }).execute();
  expect(await read()).toEqual(["quote b1 bob", "like m2 bob+ann"]);
  await db.deleteFrom("mutedWords").execute();

  await db.insertInto("mutedConversations").values({ userId: "me", rootId: "m1" }).execute();
  expect(await read()).toEqual(["quote b1 bob", "like m2 bob+ann"]);
  await db.deleteFrom("mutedConversations").execute();

  await db.updateTable("posts").set({ deletedAt: new Date() }).where("id", "=", "a1").execute();
  expect(await read()).toEqual(["quote b1 bob", "like m2 bob+ann"]);
});

test("pages show each group once and whole, even on a very busy day", async () => {
  const { db } = world;
  await setUp();
  const fans = Array.from({ length: 700 }, (_, index) => `fan${index}`);
  await addPeople(db, ...fans);
  const posts = Array.from({ length: 50 }, (_, index) => `p${String(index).padStart(2, "0")}`);
  await addPosts(db, ...posts.map((id) => ({ id, by: "me", ago: 150 })));
  // Mixed, so that every group has notices both before and after the end of a page.
  await tell(
    ...fans.map((by, index): Told => ({ kind: "like", by, post: posts[index % 50]!, day: 2 })),
    ...fans.map((by, index): Told => ({ kind: "like", by, post: posts[(index + 1) % 50]! })),
  );
  // And all at the same time.
  await sql`UPDATE notifications SET created_at = date_trunc('hour', created_at)`.execute(db);
  const seen: Notification[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await listNotifications(db, "me", "all", { cursor: cursor ?? undefined });
    seen.push(...page.items);
    cursor = page.next;
  } while (cursor);
  expect(new Set(seen.map((item) => item.key)).size).toBe(100);
  expect(seen).toHaveLength(100);
  expect(new Set(seen.map((item) => item.total))).toEqual(new Set([14]));
});
