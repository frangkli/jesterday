import { describe, expect, test } from "vite-plus/test";

import { addPeople, addPosts, follow, hoursAgo, useDatabase } from "../../../test/scene.ts";
import { loadProfileFeed, type ProfileTab } from "./profile.ts";

const world = useDatabase();

async function read(viewer: string | null, tab: ProfileTab, of = "ann") {
  const { rows } = await loadProfileFeed(world.db, viewer, of, tab);
  return rows.map((row) => {
    if (row.kind === "deleted") return `- ${row.what} ${row.count}`;
    const parent = row.parent
      ? ` to ${"gone" in row.parent ? row.parent.gone : row.parent.id}`
      : "";
    return `${row.pinned ? "pinned " : ""}${row.post.id}${parent}`;
  });
}

test("each tab has its own things, and none of them what waits", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await addPosts(
    db,
    { id: "b1", by: "bob", ago: 90 },
    { id: "b2", by: "bob", ago: 90, deleted: "live" },
    { id: "a1", by: "ann", ago: 80, media: true },
    { id: "a2", by: "ann", ago: 70, quotes: "b1" },
    { id: "a3", by: "ann", ago: 60 },
    { id: "a4", by: "ann", ago: 50, deleted: "waiting" },
    { id: "a5", by: "ann", ago: 40, answers: "b1", media: true },
    { id: "a6", by: "ann", ago: 35, answers: "b2" },
    { id: "a7", by: "ann", ago: 30, answers: "b1", deleted: "live" },
    { id: "a8", by: "ann", ago: 20, reposts: "b1" },
    { id: "a9", by: "ann", ago: 10, reposts: "b1", deleted: "live" },
    { id: "w1", by: "ann", ago: -10, media: true },
    { id: "w2", by: "ann", ago: -10, deleted: "waiting" },
    { id: "w3", by: "ann", ago: -10, reposts: "a1" },
  );
  await db.updateTable("users").set({ pinnedPostId: "a2" }).where("id", "=", "ann").execute();
  for (const viewer of ["me", "ann", null]) {
    expect(await read(viewer, "posts")).toEqual(["pinned a2", "- post 1", "a3", "a1"]);
    expect(await read(viewer, "replies")).toEqual(["a6 to deleted", "a5 to b1"]);
    expect(await read(viewer, "reposts")).toEqual(["- repost 1", "b1"]);
    expect(await read(viewer, "media")).toEqual(["a5", "a1"]);
  }
});

test("likes are only for yourself, the latest first", async () => {
  const { db } = world;
  await addPeople(db, "me", "ann", "bob");
  await addPosts(db, { id: "a1", by: "ann", ago: 1 }, { id: "a2", by: "ann", ago: 2 });
  await addPosts(db, { id: "b1", by: "bob", ago: 3 });
  await db
    .insertInto("likes")
    .values([
      { userId: "me", postId: "a1", createdAt: hoursAgo(5) },
      { userId: "me", postId: "a2", createdAt: hoursAgo(4) },
      { userId: "me", postId: "b1", createdAt: hoursAgo(3) },
    ])
    .execute();
  await db.insertInto("blocks").values({ blockerId: "bob", blockedId: "me" }).execute();
  expect(await read("me", "likes", "me")).toEqual(["a2", "a1"]);
  await expect(read("ann", "likes", "me")).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(read(null, "likes", "me")).rejects.toMatchObject({ code: "FORBIDDEN" });
});

describe("between people", () => {
  test("a block empties every tab, both ways", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann");
    await addPosts(
      db,
      { id: "a1", by: "ann", media: true },
      { id: "a2", by: "ann", answers: "a1" },
      { id: "a3", by: "ann", reposts: "a1" },
    );
    await db.insertInto("blocks").values({ blockerId: "ann", blockedId: "me" }).execute();
    for (const tab of ["posts", "replies", "reposts", "media"] as const) {
      expect(await read("me", tab)).toEqual([]);
      expect(await read(null, tab)).toHaveLength(1);
    }
    await db.updateTable("blocks").set({ blockerId: "me", blockedId: "ann" }).execute();
    expect(await read("me", "posts")).toEqual([]);
  });

  test("a mute hides nothing on their own page", async () => {
    const { db } = world;
    await addPeople(db, "me", "ann");
    await follow(db, "me", "ann");
    await addPosts(db, { id: "a1", by: "ann" });
    await db.insertInto("mutes").values({ muterId: "me", mutedId: "ann" }).execute();
    expect(await read("me", "posts")).toEqual(["a1"]);
  });
});

test("pages neither repeat nor skip rows that share a time, nor the pinned one", async () => {
  const { db } = world;
  await addPeople(db, "ann");
  const ids = Array.from({ length: 45 }, (_, index) => `p${String(index).padStart(2, "0")}`);
  await addPosts(db, ...ids.map((id) => ({ id, by: "ann" })));
  await db
    .updateTable("posts")
    .set({ publishedAt: hoursAgo(5) })
    .execute();
  await db.updateTable("users").set({ pinnedPostId: "p33" }).execute();
  const seen: string[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await loadProfileFeed(db, null, "ann", "posts", { cursor: cursor ?? undefined });
    seen.push(...page.rows.map((row) => row.key));
    cursor = page.next;
  } while (cursor);
  expect(seen[0]).toBe("p33");
  expect(seen.toSorted()).toEqual(ids);
});
