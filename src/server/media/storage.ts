import { sql } from "kysely";

import type { Database } from "../db.ts";
import { env } from "../env.ts";
import { logFailure } from "../errors.ts";
import { bucket } from "./bucket.ts";
import { type FileType, typeOf } from "./file.ts";
import { folder } from "./folder.ts";

/** Where files live. Every key was made by `newKey`. */
export interface Storage {
  /** An address the browser can PUT exactly this file to, for a few minutes. */
  uploadUrl(key: string, type: FileType, bytes: number): Promise<string>;
  save(key: string, type: FileType, data: Uint8Array<ArrayBuffer>): Promise<void>;
  has(key: string): Promise<boolean>;
  /** A file that is already gone is fine. */
  remove(key: string): Promise<void>;
  /** Answers a GET or HEAD for /media/{key}. */
  serve(key: string, type: FileType, request: Request): Promise<Response>;
}

let shared: Storage | undefined;

export function storage(): Storage {
  return (shared ??= env().BUCKET_NAME ? bucket() : folder());
}

/**
 * Writes down files that nothing shows any more, in the transaction that lets go of them. They can't
 * come back, so only delete them after it commits: `removeFiles` takes what this returns.
 */
export async function letGo(tx: Database, keys: readonly (string | null)[]) {
  // GIFs from elsewhere have whole addresses as their key, and were never ours.
  const ours = keys.flatMap((key) => (key && typeOf(key) ? key : []));
  if (ours.length > 0)
    await sql`INSERT INTO left_to_delete SELECT unnest(${ours}::text[]) ON CONFLICT DO NOTHING`.execute(
      tx,
    );
  return ours;
}

/** Deletes files that were let go. What fails stays written down, for the next clean-up. */
export async function removeFiles(db: Database, keys: readonly string[]) {
  const remove = async (key: string) => {
    await storage().remove(key);
    await db.deleteFrom("leftToDelete").where("key", "=", key).execute();
  };
  for (let start = 0; start < keys.length; start += 20) {
    const tries = await Promise.allSettled(keys.slice(start, start + 20).map(remove));
    const failed = tries.filter((one) => one.status === "rejected");
    if (failed[0]) logFailure("[media] deleting files", failed[0].reason);
    // One file that can't be deleted must not keep the others. When all of them fail, storage is away.
    if (failed.length === tries.length) return;
  }
}
