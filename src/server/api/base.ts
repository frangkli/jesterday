import { implement, ORPCError } from "@orpc/server";

import { contract } from "#/shared/contract.ts";

import { viewerOf } from "../auth/viewer.ts";
import { db } from "../db.ts";
import { timeZoneOf } from "../zone.ts";

/**
 * For everything that also works signed out. `viewer` is a user id, or null, and `timeZone` is where
 * their days begin and end.
 */
export const open = implement(contract)
  .$context<{ headers: Headers }>()
  .use(async ({ context: { headers }, next }) => {
    const [viewer, timeZone] = await Promise.all([viewerOf(headers), timeZoneOf(db(), headers)]);
    return next({ context: { viewer, timeZone } });
  });

/** For everything that needs an account. */
export const signedIn = open.use(({ context: { viewer }, next }) => {
  if (viewer === null) throw new ORPCError("UNAUTHORIZED", { message: "Sign in first." });
  return next({ context: { viewer } });
});

/** The answer of everything that has nothing to say. */
export const done = { ok: true } as const;
