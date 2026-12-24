import { sql } from "kysely";

import type { Database } from "../db.ts";
import { invalid } from "../errors.ts";
import { oneLine } from "../text.ts";
import { pageOfPeople } from "./read.ts";

/** Every post in a feed is checked against all of them. */
const MOST_WORDS = 200;

export const listMuted = (db: Database, viewer: string, cursor?: string) =>
  pageOfPeople(db, viewer, cursor, {
    from: sql`mutes`,
    where: sql`muter_id = ${viewer}`,
    id: "mutedId",
    at: "createdAt",
  });

export const listBlocked = (db: Database, viewer: string, cursor?: string) =>
  pageOfPeople(db, viewer, cursor, {
    from: sql`blocks`,
    where: sql`blocker_id = ${viewer}`,
    id: "blockedId",
    at: "createdAt",
  });

/** The latest first. */
export async function listMutedWords(db: Database, viewer: string): Promise<string[]> {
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
    const words = await listMutedWords(db, viewer);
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
  return listMutedWords(db, viewer);
}
