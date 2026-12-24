import { setTimeout } from "node:timers/promises";

import { auth, clerkClient, clerkMiddleware } from "@clerk/tanstack-react-start/server";

import { env } from "../env.ts";
import { unavailable } from "../errors.ts";

const PATIENCE = 5_000;

interface Keys {
  publishableKey: string;
  secretKey: string;
  jwtKey: string | undefined;
  authorizedParties?: string[];
}
let known: Keys | null | undefined;

/** Null when real accounts are not set up, which is how most people run this at home. */
function keys() {
  if (known !== undefined) return known;
  const { CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, CLERK_JWT_KEY, APP_URL } = env();
  const isComplete = /^pk_(test|live)_/.test(CLERK_PUBLISHABLE_KEY ?? "") && CLERK_SECRET_KEY;
  if (!isComplete && (CLERK_PUBLISHABLE_KEY || CLERK_SECRET_KEY))
    console.error("[auth] Clerk needs both of its keys. Until then nobody can sign in.");
  known =
    CLERK_PUBLISHABLE_KEY && isComplete
      ? {
          publishableKey: CLERK_PUBLISHABLE_KEY,
          secretKey: CLERK_SECRET_KEY,
          jwtKey: CLERK_JWT_KEY,
          // Refuses a session that another site under the same domain got hold of.
          ...(APP_URL ? { authorizedParties: [new URL(APP_URL).origin] } : {}),
        }
      : null;
  return known;
}

/** The key browsers use, or null without real accounts. */
export const publicKey = () => keys()?.publishableKey ?? null;

/** Reads the session of each request, renews it when it has to, and gives the browser its public key. */
export function sessionMiddleware() {
  const options = keys();
  return options ? [clerkMiddleware(options)] : [];
}

/** The Clerk account that sent the current request, from its cookie or Authorization header. */
export async function currentAccount(): Promise<string | null> {
  return keys() ? (await auth()).userId : null;
}

/** Clerk's own answer, or a clear error when there is none within a few seconds. */
async function ask<Answer>(question: Promise<Answer>): Promise<Answer> {
  const late = async (): Promise<never> => {
    await setTimeout(PATIENCE, undefined, { ref: false });
    throw new Error("Clerk takes too long");
  };
  try {
    return await Promise.race([question, late()]);
  } catch (error) {
    if (isMissing(error)) throw error;
    console.error("[auth] Clerk failed:", error instanceof Error ? error.message : error);
    throw unavailable("Accounts can’t be reached right now. Try again in a few minutes.");
  }
}
const isMissing = (error: unknown) =>
  error instanceof Error && "status" in error && error.status === 404;

interface Suggestion {
  handle: string;
  name: string;
  /** An address elsewhere. Copy it when the person keeps it. */
  photo: string | null;
}

/**
 * What a profile could start from. Null when the account was deleted a moment ago. We never ask for
 * the tokens that Clerk holds for X.
 */
export async function suggestionFrom(account: string): Promise<Suggestion | null> {
  try {
    const user = await ask(clerkClient(keys()!).users.getUser(account));
    const x = user.externalAccounts.find(({ provider }) => /(^|_)(x|twitter)$/.test(provider));
    const email = user.primaryEmailAddress?.emailAddress.split("@")[0];
    const handle = x?.username ?? user.username ?? email ?? "";
    return {
      handle,
      name: user.fullName ?? ([x?.firstName, x?.lastName].filter(Boolean).join(" ") || handle),
      photo: user.hasImage ? user.imageUrl : x?.imageUrl || null,
    };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function deleteAccount(account: string) {
  try {
    await ask(clerkClient(keys()!).users.deleteUser(account));
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}
