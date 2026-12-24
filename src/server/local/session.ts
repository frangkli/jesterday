import type { Database } from "../db.ts";

/** Holds the id of a sample person. Only looked at while LOCAL_TOOLS is on. */
const COOKIE = "sample";
const ATTRIBUTES = "Path=/; HttpOnly; SameSite=Lax";

export const signInAs = (id: string) => `${COOKIE}=${id}; ${ATTRIBUTES}; Max-Age=31536000`;
export const signOut = `${COOKIE}=; ${ATTRIBUTES}; Max-Age=0`;

/** The sample person this browser chose to be, or null. Never a real account, whatever the cookie says. */
export async function sampleViewer(db: Database, headers: Headers): Promise<string | null> {
  const id = new RegExp(`(?:^|; )${COOKIE}=([0-9a-z]{16})(?:;|$)`).exec(
    headers.get("cookie") ?? "",
  )?.[1];
  if (!id) return null;
  const person = await db
    .selectFrom("users")
    .select("id")
    .where("id", "=", id)
    .where("sample", "=", true)
    .executeTakeFirst();
  return person?.id ?? null;
}
