import type { Database } from "../db.ts";
import { logFailure } from "../errors.ts";
import { removeUnusedCards } from "./link.ts";
import { removeFiles } from "./storage.ts";
import { removeUnusedUploads } from "./upload.ts";

const HOUR = 3_600_000;
let next = 0;

/** For the publisher's loop, which must not wait for it. */
export function cleanUpHourly(db: Database) {
  if (Date.now() < next) return;
  next = Date.now() + HOUR;
  void cleanUp(db);
}

/** Lets go of files that nothing shows, and deletes all that could not be deleted before. */
export async function cleanUp(db: Database) {
  for (const step of [removeUnusedUploads, removeUnusedCards, removeLeftFiles])
    await step(db).catch((error: unknown) => logFailure("[media]", error));
}

async function removeLeftFiles(db: Database) {
  const left = await db.selectFrom("leftToDelete").select("key").execute();
  await removeFiles(
    db,
    left.map(({ key }) => key),
  );
}
