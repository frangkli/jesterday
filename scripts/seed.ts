import { readFile } from "node:fs/promises";

import { type Insertable, sql } from "kysely";

import { recount } from "#/server/auth/recount.ts";
import { removePeople } from "#/server/auth/remove.ts";
import { connect, type Database } from "#/server/db.ts";
import { env } from "#/server/env.ts";
import { typeOf } from "#/server/media/file.ts";
import { storage } from "#/server/media/storage.ts";
import type { DB } from "#/server/schema.gen.ts";
import { spaceOut } from "#/shared/search.ts";

import { World } from "../sample/world.ts";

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

/** Fills the database with sample people and everything they did, as if it had been used for years. */
export async function seed(db: Database) {
  const world = new World(Date.now());
  await Promise.all(
    Array.from(world.files, async ([key, file]) =>
      storage().save(key, typeOf(key)!, new Uint8Array(await readFile(file))),
    ),
  );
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

if (import.meta.main) {
  if (!env().LOCAL_TOOLS) throw new Error("Sample people are only for a developer’s machine.");
  const db = connect(env().DATABASE_URL);
  const there = await db.selectFrom("users").select("id").where("sample", "=", true).execute();
  if (there.length > 0 && !process.argv.includes("--reset")) {
    console.log("The sample people are already here. Start over with --reset.");
  } else {
    if (there.length > 0)
      await removePeople(
        db,
        there.map(({ id }) => id),
      );
    const { users, posts } = await seed(db);
    console.log(`Added ${users.length} sample people and ${posts.length} posts and replies.`);
  }
  await db.destroy();
}
