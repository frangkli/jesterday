import { ORPCError } from "@orpc/server";
import { type RawBuilder, sql } from "kysely";

import type { Database } from "./db.ts";

interface Pace {
  most: number;
  minutes: number;
  /** When it works again, such as "tomorrow". */
  again: string;
}

/**
 * One at a time per person, until the transaction ends. So two requests at once can't both be the
 * last one that a limit allows, or save the same thing twice. Lock posts before this.
 */
export const lockPerson = (tx: Database, id: string) =>
  tx.selectFrom("users").select("id").where("id", "=", id).forNoKeyUpdate().execute();

export const tooMuch = (what: string, again: string) =>
  new ORPCError("TOO_MANY_REQUESTS", { message: `That’s a lot of ${what}. Try again ${again}.` });

/**
 * Fails for someone who does one thing far more often than people do. Call it in the transaction that
 * goes on to do it. `times` is a query for when they did it, as `at`: counting what is in the
 * database works for any number of server processes.
 */
export async function checkPace(
  tx: Database,
  viewer: string,
  what: string,
  times: RawBuilder<{ at: Date }>,
  ...paces: Pace[]
) {
  await lockPerson(tx, viewer);
  for (const { most, minutes, again } of paces) {
    const { rows } = await sql<{ isOver: boolean }>`
      SELECT count(*) >= ${most} AS is_over FROM (${times}) done
      WHERE at > now() - make_interval(mins => ${minutes})
    `.execute(tx);
    if (rows[0]?.isOver) throw tooMuch(what, again);
  }
}

export const DAY = { minutes: 24 * 60, again: "tomorrow" };
