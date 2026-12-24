import { sql } from "kysely";

import type { Database } from "../db.ts";
import { notBlocked, type Viewer } from "../people/read.ts";

/** Who reads, and the words they never want to see as one pattern for Postgres. */
export interface Reader {
  viewer: Viewer;
  mutedWords: string | null;
  /** Where their days begin and end. */
  timeZone: string;
}

export async function loadReader(db: Database, viewer: Viewer, timeZone = "UTC"): Promise<Reader> {
  if (viewer === null) return { viewer, mutedWords: null, timeZone };
  const rows = await db
    .selectFrom("mutedWords")
    .select("word")
    .where("userId", "=", viewer)
    .execute();
  return { viewer, mutedWords: patternFor(rows.map((row) => row.word)), timeZone };
}

/** Languages that put no space between words. */
const UNSPACED =
  /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}]/u;
const isInWord = (letter: string) => /[\p{L}\p{M}\p{N}_]/u.test(letter) && !UNSPACED.test(letter);
const escape = (word: string) =>
  word.replaceAll(/[\\^$.*+?()[\]{}|]/g, "\\$&").replaceAll(/\s+/g, "\\s+");

/**
 * Finds whole words: "art" is in "#art" and "Art!", not in "party". Words that begin and end alike
 * share one check, which makes a long list twice as fast.
 */
function patternFor(words: string[]): string | null {
  const patterns: string[] = [];
  for (const start of [true, false])
    for (const end of [true, false]) {
      const alike = words.filter((word) => {
        const letters = Array.from(word);
        return isInWord(letters.at(0)!) === start && isInWord(letters.at(-1)!) === end;
      });
      if (alike.length > 0)
        patterns.push(
          `${start ? "(?<!\\w)" : ""}(?:${alike.map(escape).join("|")})${end ? "(?!\\w)" : ""}`,
        );
    }
  return patterns.join("|") || null;
}

/** Leaves out people the reader muted, and those where either blocked the other. */
export const isWelcome = ({ viewer }: Pick<Reader, "viewer">, column: string) => sql<boolean>`(
  ${notBlocked(viewer, column)}
  AND NOT EXISTS (SELECT FROM mutes WHERE muter_id = ${viewer} AND muted_id = ${sql.ref(column)})
)`;

/** Without muted words, in the post itself or in the one it quotes. Your own always pass. */
export const isClean = ({ viewer, mutedWords }: Reader, post: string) =>
  mutedWords === null
    ? sql<boolean>`true`
    : sql<boolean>`(${sql.ref(`${post}.authorId`)} = ${viewer} OR NOT EXISTS (
        SELECT FROM posts written, jsonb_array_elements(written.parts) part
        WHERE written.id IN (${sql.ref(`${post}.id`)}, ${sql.ref(`${post}.quoteId`)})
          AND part ->> 'text' ~* ${mutedWords}
      ))`;

/** A post the reader may see and wants to: out, still there, not hidden, by nobody they avoid. */
export const isWanted = (reader: Reader, post: string) => sql<boolean>`(
  ${sql.ref(`${post}.publishedAt`)} IS NOT NULL AND ${sql.ref(`${post}.deletedAt`)} IS NULL
  AND ${isWelcome(reader, `${post}.authorId`)}
  AND NOT EXISTS (
    SELECT FROM hidden_posts
    WHERE user_id = ${reader.viewer ?? ""} AND post_id = ${sql.ref(`${post}.id`)}
  )
  AND ${isClean(reader, post)}
)`;
