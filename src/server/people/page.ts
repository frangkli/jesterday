import { type RawBuilder, sql } from "kysely";

import type { PersonCard } from "#/shared/contract.ts";

import { type Database, exact, readCursor, writeCursor } from "../db.ts";
import { loadCards, type Viewer } from "./read.ts";

const PAGE = 30;

interface Source {
  /** A table of who joined what and when, such as `follows`. */
  table: "blocks" | "follows" | "listFollows" | "listMembers" | "mutes";
  /** Its column with the people to show. */
  person: string;
  where: RawBuilder<boolean>;
}

/** People from a table that says since when, the latest first. */
export async function pageOfPeople(
  db: Database,
  viewer: Viewer,
  { table, person, where }: Source,
  cursor: string | undefined,
): Promise<{ items: PersonCard[]; next: string | null }> {
  const after = readCursor(cursor);
  const id = sql.ref(person);
  const { rows } = await sql<{ id: string; at: string }>`
    SELECT ${id} AS id, ${exact("created_at")} AS at
    FROM ${sql.table(table)}
    WHERE ${where}
      AND ${after ? sql`(created_at, ${id}) < (${after.at}, ${after.id})` : sql`true`}
    ORDER BY created_at DESC, ${id} DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = rows.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    items: await loadCards(
      db,
      viewer,
      shown.map((row) => row.id),
    ),
    next: rows.length > PAGE && last ? writeCursor(last) : null,
  };
}
