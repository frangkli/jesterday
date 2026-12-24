import { CamelCasePlugin, Kysely, PostgresDialect, type RawBuilder, sql } from "kysely";
import pg from "pg";

import { env } from "./env.ts";
import type { DB } from "./schema.gen.ts";

/** Also fits a transaction, so every function here works inside one. */
export type Database = Kysely<DB>;

export function connect(connectionString: string, max = 10): Database {
  // allowExitOnIdle lets the process end by itself once the server has closed.
  // Our queries read few rows. Compiling them first can take a hundred times as long as running them.
  const options = "-c jit=off";
  const pool = new pg.Pool({ connectionString, max, options, allowExitOnIdle: true });
  // Without a listener, a dropped idle connection crashes the process.
  pool.on("error", (error) => console.error("[db] idle connection failed:", error.message));
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool }),
    // Leaves what is inside jsonb alone: its keys are already ours.
    plugins: [new CamelCasePlugin({ maintainNestedObjectKeys: true })],
  });
}

let shared: Database | undefined;

/** Connects on first use, so a build or a component test needs no database. */
export function db() {
  return (shared ??= connect(env().DATABASE_URL));
}

/** A time as text with microseconds, for cursors. A JS Date would round it and repeat or skip rows. */
export const exact = (column: string): RawBuilder<string> =>
  sql<string>`to_char(${sql.ref(column)} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Where a page ended: a time and an id, so rows with the same time are never skipped. */
export interface Cursor {
  at: string;
  id: string;
}

export const writeCursor = ({ at, id }: Cursor) => `${at}|${id}`;

/** A cursor we did not write reads as the first page. */
export function readCursor(cursor: string | undefined): Cursor | null {
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)\|([0-9a-z:]{1,60})$/.exec(cursor ?? "");
  return match?.[1] && match[2] ? { at: match[1], id: match[2] } : null;
}
