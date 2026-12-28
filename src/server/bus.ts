import { sql } from "kysely";
import pg from "pg";
import { z } from "zod";

import { type Database, openSocket } from "./db.ts";
import { env } from "./env.ts";
import { logFailure } from "./errors.ts";

/**
 * What server processes tell each other, through Postgres. `to` is for one person only, and never
 * reaches anyone else. Waiting posts must never be mentioned to anyone but their author.
 */
const Changes = z.object({
  replies: z.int().optional(),
  reposts: z.int().optional(),
  quotes: z.int().optional(),
  likes: z.int().optional(),
});
export const BusEvent = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("published"),
    id: z.string(),
    authorId: z.string(),
    repostOf: z.string().optional(),
  }),
  z.object({
    kind: z.literal("deleted"),
    id: z.string(),
    authorId: z.string(),
    repostOf: z.string().optional(),
    dueAt: z.string().optional(),
  }),
  z.object({ kind: z.literal("counts"), id: z.string(), counts: Changes }),
  z.object({
    kind: z.literal("reply"),
    id: z.string(),
    parentId: z.string(),
    rootId: z.string(),
  }),
  /** New in someone's notifications. */
  z.object({ kind: z.literal("inbox"), to: z.string() }),
  /** Someone's own list of waiting posts changed, perhaps in another tab. */
  z.object({ kind: z.literal("scheduled"), to: z.string() }),
  /** What someone did to a post, for their other tabs and devices. */
  z.object({
    kind: z.literal("mine"),
    to: z.string(),
    id: z.string(),
    mine: z.object({
      liked: z.boolean().optional(),
      saved: z.boolean().optional(),
      repost: z.object({ id: z.string(), dueAt: z.string(), live: z.boolean() }).nullish(),
    }),
  }),
  /** Someone has another name, handle or photo. Also for their other tabs. */
  z.object({ kind: z.literal("profile"), to: z.string() }),
]);
export type BusEvent = z.infer<typeof BusEvent>;

/** `resync` means "you may have missed something, fetch again". */
export type BusMessage = BusEvent | { kind: "resync" };

/** Tells every process, once the transaction commits. Nobody hears of it if it rolls back. */
export async function announce(db: Database, ...events: BusEvent[]) {
  if (events.length === 0) return;
  await sql`SELECT pg_notify('events', value) FROM jsonb_array_elements_text(${JSON.stringify(events.map((event) => JSON.stringify(event)))}::jsonb)`.execute(
    db,
  );
}

const listeners = new Set<(message: BusMessage) => void>();

function broadcast(message: BusMessage) {
  for (const listener of listeners) listener(message);
}

export function subscribe(listener: (message: BusMessage) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Nothing may happen for hours. Asking this often tells a quiet connection from a dead one. */
const HEARTBEAT_MS = 5_000;

/** Holds one LISTEN connection and reconnects when it drops. Returns a function that stops it. */
export function startBus() {
  let client: pg.Client;
  let heartbeat: NodeJS.Timeout | undefined;
  let retry: NodeJS.Timeout | undefined;
  let stopped = false;

  async function connect() {
    client = new pg.Client({ connectionString: env().DATABASE_URL, stream: openSocket });
    client.on("error", (error) => console.error("[bus]", error.message));
    client.on("end", () => {
      clearTimeout(heartbeat);
      if (!stopped) retry = setTimeout(() => void connect(), 1000);
    });
    client.on("notification", ({ payload }) => {
      const event = BusEvent.safeParse(JSON.parse(payload ?? "null"));
      if (event.success) broadcast(event.data);
    });
    try {
      await client.connect();
      await client.query("LISTEN events");
      beat();
      broadcast({ kind: "resync" });
    } catch (error) {
      logFailure("[bus] connecting", error);
    }
  }

  function beat() {
    heartbeat = setTimeout(() => {
      // Without an answer the connection ends, which is dealt with above.
      client.query("SELECT 1").then(beat, () => {});
    }, HEARTBEAT_MS);
  }

  void connect();
  return async () => {
    stopped = true;
    clearTimeout(retry);
    await client.end();
  };
}
