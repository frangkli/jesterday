import { CamelCasePlugin, Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { env } from "./env.ts";
import type { DB } from "./schema.gen.ts";

/** Also fits a transaction, so every function here works inside one. */
export type Database = Kysely<DB>;

export function connect(connectionString: string, max = 10): Database {
  // Our queries read few rows. Compiling them first can take a hundred times as long as running them.
  const options = "-c jit=off";
  // allowExitOnIdle lets the process end by itself once the server has closed.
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
