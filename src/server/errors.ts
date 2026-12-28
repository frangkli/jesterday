import { randomInt } from "node:crypto";

import { ORPCError, ValidationError } from "@orpc/server";
import pg from "pg";

export const notFound = (what = "That") =>
  new ORPCError("NOT_FOUND", { message: `${what} doesn’t exist.` });
export const forbidden = (message: string) => new ORPCError("FORBIDDEN", { message });
export const invalid = (message: string) => new ORPCError("BAD_REQUEST", { message });
export const unavailable = (message: string) => new ORPCError("SERVICE_UNAVAILABLE", { message });

/**
 * An error in words for the log, without what people wrote. Never log one as it is: Postgres adds the
 * whole row that didn't fit, which can be a post that waits, and says a value that it can't read.
 */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return `something of the type ${typeof error} was thrown`;
  const code = "code" in error ? ` ${String(error.code)}` : "";
  const isAboutValue = error instanceof pg.DatabaseError && error.code?.startsWith("22");
  // An answer that isn't what the contract says: the places, without what is there.
  const issues = error instanceof ValidationError ? error.issues : [];
  const steps = error.stack?.split("\n").filter((line) => /^ +at /.test(line)) ?? [];
  return [
    `${error.name}${code}: ${isAboutValue ? "a value was refused" : error.message}`,
    ...issues.map(({ path, message }) => `    at ${JSON.stringify(path)}: ${message}`),
    // Kysely adds its own steps to those of Postgres, and most are the same.
    ...new Set(steps),
    ...(error.cause === undefined ? [] : [`because of ${describe(error.cause)}`]),
  ].join("\n");
}

/** Logs what broke and returns what to say about it: a number that finds it in the log. */
export function logFailure(what: string, error: unknown): string {
  const number = randomInt(1e7, 1e8);
  console.error(`${what} failed, ${number}: ${describe(error)}`);
  return `Something went wrong on our side. If you tell us about it, add this number: ${number}`;
}

/** For everything the API does, also while a page is rendered here. An answer of our own goes on. */
export function hideFailure(error: unknown, { path }: { path: readonly string[] }) {
  if (error instanceof ORPCError && error.code !== "INTERNAL_SERVER_ERROR") return;
  throw new ORPCError("INTERNAL_SERVER_ERROR", {
    message: logFailure(`[api] ${path.join(".")}`, error),
  });
}
