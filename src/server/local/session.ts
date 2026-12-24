import { newId } from "#/shared/id.ts";

import type { Database } from "../db.ts";

/** Only looked at while LOCAL_TOOLS is on: the id of a sample person, or an account of our own making. */
const SAMPLE = "sample";
const NEWCOMER = "newcomer";
const ATTRIBUTES = "Path=/; HttpOnly; SameSite=Lax";

const set = (name: string, value: string) => `${name}=${value}; ${ATTRIBUTES}; Max-Age=31536000`;
const forget = (name: string) => `${name}=; ${ATTRIBUTES}; Max-Age=0`;

/** Counts for more than a newcomer, so that one can stay. */
export const signInAs = (id: string) => set(SAMPLE, id);
/** Someone who signs in for the first time. Stands for an account at Clerk, which needs its keys. */
export const signInAsNewcomer = () => [set(NEWCOMER, `local_${newId()}`), forget(SAMPLE)];
export const signOut = [forget(SAMPLE), forget(NEWCOMER)];

const readCookie = (headers: Headers, name: string, value: string) =>
  new RegExp(`(?:^|; )${name}=(${value})(?:;|$)`).exec(headers.get("cookie") ?? "")?.[1];

/** The sample person this browser chose to be, or null. Never a real account, whatever the cookie says. */
export async function sampleViewer(db: Database, headers: Headers): Promise<string | null> {
  const id = readCookie(headers, SAMPLE, "[0-9a-z]{16}");
  if (!id) return null;
  const person = await db
    .selectFrom("users")
    .select("id")
    .where("id", "=", id)
    .where("sample", "=", true)
    .executeTakeFirst();
  return person?.id ?? null;
}

export const newcomerAccount = (headers: Headers) =>
  readCookie(headers, NEWCOMER, "local_[0-9a-z]{16}") ?? null;
export const isNewcomer = (account: string) => account.startsWith("local_");
