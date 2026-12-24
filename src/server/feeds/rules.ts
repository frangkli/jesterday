import { expressionBuilder, sql } from "kysely";

import type { Database } from "../db.ts";
import { notBlocked, type Viewer } from "../people/read.ts";
import type { DB } from "../schema.gen.ts";

/** Who reads, and the words they never want to see as one pattern for Postgres. */
export interface Reader {
  viewer: Viewer;
  mutedWords: string | null;
}

export async function loadReader(db: Database, viewer: Viewer): Promise<Reader> {
  if (viewer === null) return { viewer, mutedWords: null };
  const rows = await db
    .selectFrom("mutedWords")
    .select("word")
    .where("userId", "=", viewer)
    .execute();
  return { viewer, mutedWords: rows.map((row) => wordPattern(row.word)).join("|") || null };
}

/** Languages that put no space between words. */
const UNSPACED =
  /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}]/u;
const endsWord = (letter: string) => /[\p{L}\p{M}\p{N}_]/u.test(letter) && !UNSPACED.test(letter);

/** Finds whole words: "art" is in "#art" and "Art!", not in "party". */
function wordPattern(word: string) {
  const letters = Array.from(word);
  const inside = word.replaceAll(/[\\^$.*+?()[\]{}|]/g, "\\$&").replaceAll(/\s+/g, "\\s+");
  return (
    (endsWord(letters.at(0)!) ? "(?<!\\w)" : "") +
    inside +
    (endsWord(letters.at(-1)!) ? "(?!\\w)" : "")
  );
}

/** Leaves out people the reader muted, and those where either blocked the other. */
export const isWelcome = ({ viewer }: Reader, column: string) => sql<boolean>`(
  ${notBlocked(viewer, column)(expressionBuilder<DB>())} AND NOT EXISTS (
    SELECT FROM mutes WHERE muter_id = ${viewer ?? ""} AND muted_id = ${sql.ref(column)}
  )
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
