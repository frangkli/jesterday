import type { Database } from "../db.ts";
import { logFailure } from "../errors.ts";
import { removeUnusedCards } from "./link.ts";
import { removeUnusedUploads } from "./upload.ts";

const HOUR = 3_600_000;
let next = 0;

/** Lets go of files that nothing shows. For the publisher's loop, which must not wait for it. */
export function cleanUpHourly(db: Database) {
  if (Date.now() < next) return;
  next = Date.now() + HOUR;
  for (const remove of [removeUnusedUploads, removeUnusedCards])
    remove(db).catch((error: unknown) => logFailure("[media]", error));
}
