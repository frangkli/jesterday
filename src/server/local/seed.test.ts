import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { sql } from "kysely";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { LIMITS } from "#/shared/limits.ts";
import { isValidText } from "#/shared/text.ts";

import { seed } from "../../../scripts/seed.ts";
import { createWorld, type World } from "../../../test/world.ts";
import { removePeople } from "../auth/remove.ts";
import { storage } from "../media/storage.ts";

let world: World;
let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "media-"));
  process.env.MEDIA_DIR = folder;
  world = await createWorld();
  await seed(world.db);
}, 60_000);
afterAll(async () => {
  await world.end();
  await rm(folder, { recursive: true });
});

test("sample posts follow the rules everyone else has to follow", async () => {
  await world.expectRightCounts();
  const { rows: rushed } = await sql`
    SELECT id FROM posts WHERE kind <> 'reply' AND due_at < written_at + interval '7 days'
    UNION ALL
    SELECT later.id FROM posts later JOIN posts original ON original.id = coalesce(later.quote_id, later.repost_of_id)
    WHERE original.published_at IS NULL OR later.written_at < original.published_at
    UNION ALL
    SELECT id FROM posts WHERE written_at > now() OR published_at > now()
  `.execute(world.db);
  expect(rushed).toEqual([]);

  const posts = await world.db.selectFrom("posts").select("parts").execute();
  const texts = posts.flatMap(({ parts }) => parts.map(({ text }) => text));
  expect(texts.filter((text) => !isValidText(text))).toEqual([]);
  const people = await world.db.selectFrom("users").select(["name", "bio", "location"]).execute();
  for (const { name, bio, location } of people) {
    expect(name.length).toBeLessThanOrEqual(LIMITS.name);
    expect(bio.length).toBeLessThanOrEqual(LIMITS.bio);
    expect(location.length).toBeLessThanOrEqual(LIMITS.location);
  }
});

test("the first person finds something on every page", async () => {
  const me = await world.db
    .selectFrom("users")
    .select("id")
    .where("handle", "=", "frangkli")
    .executeTakeFirstOrThrow();
  const api = world.as(me.id);
  const found = {
    forYou: (await api.feeds.list({ name: "for-you" })).rows.length,
    following: (await api.feeds.list({ name: "following" })).rows.length,
    posts: (await api.people.feed({ handle: "frangkli", tab: "posts" })).rows.length,
    media: (await api.people.feed({ handle: "samwhitlock", tab: "media" })).rows.length,
    scheduled: (await api.scheduled.list()).length,
    notifications: (await api.notifications.list({})).items.length,
    trends: (await api.search.trends()).length,
    lists: (await api.lists.all({})).length,
    drafts: (await api.drafts.list()).length,
  };
  for (const [page, count] of Object.entries(found))
    expect([page, count > 1]).toEqual([page, true]);
});

test("removing people leaves the others with the right numbers, and no files behind", async () => {
  const gone = await world.db
    .selectFrom("users")
    .select(["id", "avatar"])
    .where("handle", "in", ["kofimensah", "martaruiz", "danoye"])
    .execute();
  const { key } = await world.db
    .selectFrom("media")
    .select("key")
    .where("ownerId", "=", gone[0]!.id)
    .executeTakeFirstOrThrow();
  expect(await storage().has(key)).toBe(true);
  await removePeople(
    world.db,
    gone.map(({ id }) => id),
  );
  expect(await storage().has(key)).toBe(false);
  expect(await storage().has(gone[0]!.avatar!)).toBe(false);
  await world.expectRightCounts();
  const { rows } = await sql`
    SELECT handle FROM users
    WHERE followers <> (SELECT count(*) FROM follows WHERE followed_id = users.id)
       OR following <> (SELECT count(*) FROM follows WHERE follower_id = users.id)`.execute(
    world.db,
  );
  expect(rows).toEqual([]);
});
