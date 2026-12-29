import { Socket } from "node:net";

import { CamelCasePlugin, Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { env } from "./env.ts";
import type { DB } from "./schema.gen.ts";

/** Also fits a transaction, so every function here works inside one. */
export type Database = Kysely<DB>;

/** What we ask of Postgres for every connection. */
const SETTINGS = {
  // Our queries read few rows. Compiling them first can take a hundred times as long as running them.
  jit: "off",
  // Lets go of what someone holds who asked for too much, or who left in the middle.
  statement_timeout: "15s",
  idle_in_transaction_session_timeout: "15s",
};
const options = Object.entries(SETTINGS)
  .map(([name, value]) => `-c ${name}=${value}`)
  .join(" ");

/** Longer than Postgres takes for anything, and than the pool keeps a connection that nobody uses. */
const SILENCE_MS = 20_000;

/**
 * A connection can go silent without being closed, such as when the database moves to another machine.
 * Nothing would ever say so, and whoever waits for an answer would wait forever. So we hang up.
 */
export function openSocket() {
  const socket = new Socket();
  return socket.setTimeout(SILENCE_MS, () => {
    socket.destroy(new Error("The database went silent"));
  });
}

export function connect(connectionString: string, max = 10): Database {
  const pool = new pg.Pool({
    connectionString,
    max,
    options,
    stream: openSocket,
    // Lets the process end by itself once the server has closed.
    allowExitOnIdle: true,
  });
  // Without a listener, a dropped idle connection crashes the process.
  pool.on("error", (error) => console.error("[db] idle connection failed:", error.message));
  // The same goes for one in use, inside a transaction. Whatever is asked there next then fails.
  pool.on("connect", (client) => client.on("error", () => {}));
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

/** Errors that only say that somebody else was quicker. */
const RACES = new Set([
  "40P01", // We waited for each other, and Postgres ended this one.
  "23503", // What it points at was deleted a moment ago.
  "23505", // The same thing was saved a moment ago.
]);

/**
 * Runs `act` in a transaction, and from the start again when somebody else was quicker. Then `act`
 * sees what they did, and says what there is to say about it. Locks are taken in one order, so
 * deadlocks are rare: deleting an account can cause one, because it touches everything.
 */
export async function transact<Result>(
  database: Database,
  act: (tx: Database) => Promise<Result>,
): Promise<Result> {
  for (let tries = 1; ; tries++) {
    try {
      return await database.transaction().execute(act);
    } catch (error) {
      const isRace = error instanceof pg.DatabaseError && RACES.has(error.code ?? "");
      if (!isRace || tries === 5) throw error;
    }
  }
}
