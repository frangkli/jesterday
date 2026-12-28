import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { type Insertable, sql } from "kysely";

import { recount } from "#/server/auth/recount.ts";
import { connect, type Database } from "#/server/db.ts";
import { env } from "#/server/env.ts";
import { typeOf } from "#/server/media/file.ts";
import { storage } from "#/server/media/storage.ts";
import type { DB } from "#/server/schema.gen.ts";
import { spaceOut } from "#/shared/search.ts";

import { World } from "../sample/world.ts";
import { migrate } from "./migrate.ts";

/** Postgres takes 65,535 values at a time, and no table here has more than 26 columns. */
const CHUNK = 2500;

async function insertAll<Table extends keyof DB>(
  tx: Database,
  table: Table,
  rows: readonly Insertable<DB[Table]>[],
) {
  for (let start = 0; start < rows.length; start += CHUNK)
    await tx
      .insertInto(table)
      .values(rows.slice(start, start + CHUNK))
      .execute();
}

const saveFile = async ([key, file]: [key: string, file: string]) =>
  storage().save(key, typeOf(key)!, new Uint8Array(await readFile(file)));

/** Fills the database with sample people and everything they did, as if it had been used for years. */
export async function seed(db: Database) {
  const world = new World(Date.now());
  await Promise.all(world.files.entries().map(saveFile));
  await db.transaction().execute(async (tx) => {
    await insertAll(tx, "users", world.users);
    await insertAll(tx, "posts", world.posts);
    await insertAll(tx, "media", world.media);
    await insertAll(tx, "postPeople", world.postPeople);
    await insertAll(tx, "hashtags", world.hashtags);
    await insertAll(tx, "pollVotes", world.pollVotes);
    await insertAll(tx, "likes", world.likes);
    await insertAll(tx, "saves", world.saves);
    await insertAll(tx, "follows", world.follows);
    await insertAll(tx, "lists", world.lists);
    await insertAll(tx, "listMembers", world.listMembers);
    await insertAll(tx, "listFollows", world.listFollows);
    await insertAll(tx, "drafts", world.drafts);
    await insertAll(tx, "notifications", world.notifications);
    await tx
      .deleteFrom("linkCards")
      .where(
        "url",
        "in",
        world.linkCards.map(({ url }) => url),
      )
      .execute();
    await insertAll(tx, "linkCards", world.linkCards);

    const posts = world.posts.map(({ id }) => id);
    await recount(tx, { posts, people: world.users.map(({ id }) => id) });
    const out = await tx
      .selectFrom("posts")
      .select(["id", "parts"])
      .where("id", "in", posts)
      .where("kind", "<>", "repost")
      .where("publishedAt", "is not", null)
      .where("deletedAt", "is", null)
      .execute();
    const texts = out.map(({ id, parts }) => ({
      id,
      text: spaceOut(parts.map(({ text }) => text).join("\n")),
    }));
    await sql`
      UPDATE posts SET search = to_tsvector('plain', written.text)
      FROM jsonb_to_recordset(${JSON.stringify(texts)}::jsonb) AS written(id text, text text)
      WHERE posts.id = written.id
    `.execute(tx);
  });
  return world;
}

/** Another checkout uses the same database but has a folder of its own, where the photos are missing. */
async function restoreFiles(db: Database) {
  const { rows } = await sql<{ key: string }>`
    SELECT unnest(ARRAY[key, small_key]) AS key FROM media
    UNION SELECT unnest(ARRAY[avatar, photo, banner]) FROM users
    UNION SELECT substring(card->>'image' FROM '[^/]+$') FROM link_cards`.execute(db);
  const used = new Set(rows.map(({ key }) => key));
  const files = [...new World(Date.now()).files].filter(([key]) => used.has(key));
  const isThere = await Promise.all(files.map(([key]) => storage().has(key)));
  const missing = files.filter((_, index) => !isThere[index]);
  await Promise.all(missing.map(saveFile));
  if (missing.length > 0) console.log(`Put back missing photos and videos: ${missing.length}.`);
}

/**
 * Brings the tables up to date. A migration runs only once, so a change in an old one would do nothing
 * and nobody would know. That is why the database keeps a note of what each of them was.
 */
async function updateTables(db: Database, url: string) {
  const folder = path.join(import.meta.dirname, "../migrations");
  const names = (await readdir(folder)).filter((name) => name.endsWith(".sql")).toSorted();
  const notes = await Promise.all(
    names.map(async (name) => {
      const text = await readFile(path.join(folder, name));
      return `${name} ${createHash("sha1").update(text).digest("hex")}`;
    }),
  );
  const { rows } = await sql<{ note: string | null }>`
    SELECT obj_description('public'::regnamespace) AS note`.execute(db);
  const before = rows[0]?.note ?? "";
  const changed = names.find(
    (name, index) => before.includes(`${name} `) && !before.includes(notes[index]!),
  );
  if (changed) {
    console.error(`${changed} has changed since it made your tables.`);
    console.error("Start over with `vp run db --reset`. That deletes everything in them.");
    process.exit(1);
  }
  const applied = await migrate(url);
  if (applied.length > 0) console.log(`Applied ${applied.join(", ")}.`);
  await sql.raw(`COMMENT ON SCHEMA public IS '${notes.join(", ")}'`).execute(db);
}

if (import.meta.main) {
  const { LOCAL_TOOLS, DATABASE_URL } = env();
  if (!LOCAL_TOOLS) throw new Error("Sample people are only for a developer’s machine.");
  const db = connect(DATABASE_URL);
  if (process.argv.includes("--reset"))
    await sql`DROP SCHEMA public CASCADE; CREATE SCHEMA public`.execute(db);
  await updateTables(db, DATABASE_URL);

  const isThere = await db
    .selectFrom("users")
    .select("id")
    .where("sample", "=", true)
    .limit(1)
    .execute();
  if (isThere.length > 0) {
    await restoreFiles(db);
    console.log("The sample people are already here. Start over with `vp run db --reset`.");
  } else {
    const { users, posts } = await seed(db);
    console.log(`Added ${users.length} sample people and ${posts.length} posts and replies.`);
  }
  await db.destroy();
}
