import { ORPCError } from "@orpc/server";

export const notFound = (what = "That") =>
  new ORPCError("NOT_FOUND", { message: `${what} doesn’t exist.` });
export const forbidden = (message: string) => new ORPCError("FORBIDDEN", { message });
export const invalid = (message: string) => new ORPCError("BAD_REQUEST", { message });
export const unavailable = (message: string) => new ORPCError("SERVICE_UNAVAILABLE", { message });
