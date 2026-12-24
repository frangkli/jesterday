import { db } from "../db.ts";
import { env } from "../env.ts";
import { sampleViewer } from "../local/session.ts";

/** Who sent this request: one of our user ids, or null when signed out or without a finished profile. */
export async function viewerOf(headers: Headers): Promise<string | null> {
  return env().LOCAL_TOOLS ? await sampleViewer(db(), headers) : null;
}
