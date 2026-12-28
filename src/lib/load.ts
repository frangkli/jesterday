import { ORPCError } from "@orpc/client";
import { notFound } from "@tanstack/react-router";
import * as z from "zod/mini";

/** How long a page is held back for its contents. The server can wait longer: nothing shows yet. */
const MOMENT = import.meta.env.SSR ? 400 : 120;

/**
 * Starts what a page needs and waits a moment for it, because a page that is complete at once beats
 * one that fills in. What takes longer arrives later in its own place, and what fails says so there.
 */
export async function load(...queries: Promise<unknown>[]) {
  await Promise.race([
    Promise.allSettled(queries),
    new Promise((resolve) => {
      setTimeout(resolve, MOMENT);
    }),
  ]);
}

/**
 * The same, for what is on a page without a Suspense around it. The server waits until all of it is
 * there. If it came right after the first HTML, the browser would take over a page that has it from
 * one that doesn't, and draw everything again.
 */
export async function loadWhole(...queries: Promise<unknown>[]) {
  await (import.meta.env.SSR ? Promise.allSettled(queries) : load(...queries));
}

/** Why there is no page. Said by NotFoundPage. */
export type Missing = "missing" | "deleted" | "blocked";
const MISSING: Record<number, Missing> = {
  // An address with a mistake in it is not worth telling apart.
  400: "missing",
  404: "missing",
  410: "deleted",
  403: "blocked",
};

/** For what a page is about. Without it there is no page. */
export async function orNotFound<Answer>(query: Promise<Answer>): Promise<Answer> {
  try {
    return await query;
  } catch (error) {
    const why = error instanceof ORPCError && MISSING[error.status];
    throw why ? notFound({ data: why }) : error;
  }
}

/** The same address with someone's own handle in it, which comes first. It can be written in many ways. */
export const withHandle = (href: string, handle: string) =>
  href.replace(/^\/[^/?#]+/, `/${handle}`);

/** The title of a tab: "Saved · jesterday" */
export const title = (words: string) => ({ title: `${words} · jesterday` });

/** For what is in an address after the question mark. What makes no sense there is left out. */
export const param = <Schema extends z.ZodMiniType>(schema: Schema) =>
  // oxlint-disable-next-line promise/valid-params -- This is the catch of zod.
  z.catch(z.optional(schema), undefined);

/**
 * Where to go afterwards. Only addresses of our own, or a link could lead people elsewhere. Without
 * control characters, because browsers drop those first and then read something else than we did.
 */
export const OwnAddress = z.string().check(z.regex(/^\/(?![/\\])\P{Cc}*$/u));
