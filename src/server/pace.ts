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
 * Fails for someone who does one thing far more often than people do. `times` is a query for when
 * they did it, as `at`: counting what is in the database works for any number of server processes.
 */
export async function checkPace(
  db: Database,
  what: string,
  times: RawBuilder<{ at: Date }>,
  ...paces: Pace[]
) {
  for (const { most, minutes, again } of paces) {
    const { rows } = await sql<{ isOver: boolean }>`
      SELECT count(*) >= ${most} AS is_over FROM (${times}) done
      WHERE at > now() - make_interval(mins => ${minutes})
    `.execute(db);
    if (rows[0]?.isOver)
      throw new ORPCError("TOO_MANY_REQUESTS", {
        message: `That’s a lot of ${what}. Try again ${again}.`,
      });
  }
}

export const DAY = { minutes: 24 * 60, again: "tomorrow" };
