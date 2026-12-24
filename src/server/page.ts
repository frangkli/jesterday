import { type RawBuilder, sql } from "kysely";

import type { Database } from "./db.ts";

const PAGE = 30;

/** A time as text with microseconds, for cursors. A JS Date would round it and repeat or skip rows. */
export const exact = (column: string): RawBuilder<string> =>
  sql<string>`to_char(${sql.ref(column)} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Whether `exact` could have written this. Anyone can send a cursor, and Postgres fails on Feb 30. */
export function isExact(text: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(text)) return false;
  const time = Date.parse(text);
  return time >= 0 && new Date(time).toISOString().slice(0, 23) === text.slice(0, 23);
}

/** Where a page ended: a time and an id, so rows with the same time are never skipped. */
export interface Cursor {
  at: string;
  id: string;
}

export const writeCursor = ({ at, id }: Cursor) => `${at}|${id}`;

/** A cursor we did not write reads as the first page. */
export function readCursor(cursor: string | undefined): Cursor | null {
  const [at = "", id = ""] = cursor?.split("|") ?? [];
  return isExact(at) && /^[0-9a-z:]{1,60}$/.test(id) ? { at, id } : null;
}

export interface Source {
  from: RawBuilder<unknown>;
  where: RawBuilder<boolean>;
  /** The columns that say what to list and since when. */
  id: string;
  at: string;
}

/** One page of ids, the latest first. */
export async function pageOfIds(
  db: Database,
  cursor: string | undefined,
  { from, where, id, at }: Source,
) {
  const after = readCursor(cursor);
  const { rows } = await sql<Cursor>`
    SELECT ${sql.ref(id)} AS id, ${exact(at)} AS at FROM ${from}
    WHERE ${where} AND ${
      after ? sql`(${sql.ref(at)}, ${sql.ref(id)}) < (${after.at}, ${after.id})` : sql`true`
    }
    ORDER BY ${sql.ref(at)} DESC, ${sql.ref(id)} DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = rows.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    ids: shown.map((row) => row.id),
    next: rows.length > PAGE && last ? writeCursor(last) : null,
  };
}
