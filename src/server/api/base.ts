import { implement, ORPCError } from "@orpc/server";

import { contract } from "#/shared/contract.ts";

import { viewerOf } from "../auth/viewer.ts";

const base = implement(contract).$context<{ headers: Headers }>();

/** For everything that also works signed out. `viewer` is a user id, or null. */
export const open = base.use(async ({ context, next }) =>
  next({ context: { viewer: await viewerOf(context.headers) } }),
);

/** For everything that needs an account. */
export const signedIn = base.use(async ({ context, next }) => {
  const viewer = await viewerOf(context.headers);
  if (viewer === null) throw new ORPCError("UNAUTHORIZED", { message: "Sign in first." });
  return next({ context: { viewer } });
});

export const notFound = (what = "That") =>
  new ORPCError("NOT_FOUND", { message: `${what} doesn’t exist.` });
export const forbidden = (message: string) => new ORPCError("FORBIDDEN", { message });
export const invalid = (message: string) => new ORPCError("BAD_REQUEST", { message });
