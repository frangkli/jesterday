import { type RawBuilder, sql } from "kysely";

import type { Database } from "./db.ts";

let known: Promise<Set<string>> | undefined;

/** The names Postgres takes. It reads a file for each, so it is asked once. */
async function readNames(db: Database) {
  const { rows } = await sql<{ name: string }>`SELECT name FROM pg_timezone_names`.execute(db);
  return new Set(rows.map(({ name }) => name));
}

/** Where the days of whoever sent this begin and end. UTC when they don't say, or it makes no sense. */
export async function timeZoneOf(db: Database, headers: Headers): Promise<string> {
  const cookie = /(?:^|; )time-zone=([^;]*)/.exec(headers.get("cookie") ?? "")?.[1];
  const name = headers.get("x-time-zone") ?? cookie?.replaceAll(/%2F/gi, "/");
  if (!name) return "UTC";
  known ??= readNames(db).catch((error: unknown) => {
    known = undefined;
    throw error;
  });
  return (await known).has(name) ? name : "UTC";
}

/** The start of the day in that time zone that a moment falls on, and of the day after. */
export const startOfDay = (moment: RawBuilder<unknown>, timeZone: string) =>
  sql`date_trunc('day', ${moment}, ${timeZone})`;
export const endOfDay = (moment: RawBuilder<unknown>, timeZone: string) =>
  // Not 24 hours later: twice a year a day has 23 or 25.
  sql`date_add(${startOfDay(moment, timeZone)}, '1 day', ${timeZone})`;
