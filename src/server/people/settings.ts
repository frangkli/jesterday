import { sql } from "kysely";

import type { Database } from "../db.ts";
import { invalid } from "../errors.ts";
import { oneLine } from "../text.ts";
import { pageOfPeople } from "./page.ts";

/** Every post in a feed is checked against all of them. */
const MOST_WORDS = 200;

export const mutedPeople = (db: Database, viewer: string, cursor?: string) =>
  pageOfPeople(
    db,
    viewer,
    { table: "mutes", person: "mutedId", where: sql`muter_id = ${viewer}` },
    cursor,
  );

export const blockedPeople = (db: Database, viewer: string, cursor?: string) =>
  pageOfPeople(
    db,
    viewer,
    { table: "blocks", person: "blockedId", where: sql`blocker_id = ${viewer}` },
    cursor,
  );

/** The latest first. */
export async function mutedWords(db: Database, viewer: string): Promise<string[]> {
  const rows = await db
    .selectFrom("mutedWords")
    .select("word")
    .where("userId", "=", viewer)
    .orderBy("createdAt", "desc")
    .orderBy("word")
    .execute();
  return rows.map((row) => row.word);
}

/** Returns the new list. Capitals make no difference, so a word is kept in small letters. */
export async function setMutedWord(
  db: Database,
  viewer: string,
  word: string,
  on: boolean,
): Promise<string[]> {
  const plain = oneLine(word).normalize("NFC").toLowerCase();
  if (on && plain) {
    const words = await mutedWords(db, viewer);
    if (words.includes(plain)) return words;
    if (words.length >= MOST_WORDS)
      throw invalid(`You can mute ${MOST_WORDS} words. Remove one first.`);
    await db
      .insertInto("mutedWords")
      .values({ userId: viewer, word: plain })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  }
  if (!on)
    await db
      .deleteFrom("mutedWords")
      .where("userId", "=", viewer)
      .where("word", "=", plain)
      .execute();
  return mutedWords(db, viewer);
}
