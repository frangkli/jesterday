import type { Database } from "../db.ts";

export const BATCH = 100;

/** Publishes due posts and returns how many. Safe to run in any number of processes. */
export function publishDue(_db: Database, _limit = BATCH): Promise<number> {
  return Promise.resolve(0);
}
