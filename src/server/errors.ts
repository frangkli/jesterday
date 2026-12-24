import { ORPCError } from "@orpc/server";

export const notFound = (what = "That") =>
  new ORPCError("NOT_FOUND", { message: `${what} doesn’t exist.` });
export const forbidden = (message: string) => new ORPCError("FORBIDDEN", { message });
export const invalid = (message: string) => new ORPCError("BAD_REQUEST", { message });
export const unavailable = (message: string) => new ORPCError("SERVICE_UNAVAILABLE", { message });

/**
 * Logs what broke and says only that something did. Over HTTP the API does this by itself, but a page
 * that is rendered here carries its errors along in the HTML.
 */
export function hideFailure(error: unknown) {
  if (error instanceof ORPCError) return;
  console.error("[api]", error);
  throw new ORPCError("INTERNAL_SERVER_ERROR");
}
