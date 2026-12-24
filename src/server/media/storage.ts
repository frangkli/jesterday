import { env } from "../env.ts";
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

/** Deletes files by key. Call it after the transaction commits, because it can't be undone. */
export async function removeFiles(keys: readonly string[]) {
  // GIFs from elsewhere have whole addresses as their key, and were never ours.
  const ours = keys.filter(typeOf);
  for (let start = 0; start < ours.length; start += 20)
    await Promise.all(ours.slice(start, start + 20).map((key) => storage().remove(key)));
}
