import { isClerkAPIResponseError } from "@clerk/tanstack-react-start/errors";
import type { ClerkAPIError } from "@clerk/tanstack-react-start/types";

import { plural } from "#/lib/plural.ts";

const WORDS: Record<string, string> = {
  form_code_incorrect: "That code isn’t right.",
  verification_expired: "That code has expired. Get a new one below.",
  verification_failed: "That was one try too many. Get a new code below.",
  verification_code_too_many_attempts: "That was one try too many. Wait a minute, then try again.",
  verification_code_too_many_requests: "You just got a code. Wait a minute before the next one.",
  too_many_requests: "That was a lot at once. Wait a minute, then try again.",
  form_param_format_invalid: "That doesn’t look like an email address.",
  form_identifier_not_allowed: "That address can’t be used here.",
  oauth_access_denied: "You didn’t allow it on X, so you’re not signed in.",
};

/** What Clerk's answer means for the person in front of the screen. */
export function explainApiError({ code, message, longMessage, meta }: ClerkAPIError): string {
  if (code === "user_locked" && meta?.lockoutExpiresInSeconds) {
    const minutes = Math.max(1, Math.ceil(meta.lockoutExpiresInSeconds / 60));
    return `Too many tries. This account opens again in ${plural(minutes, "minute")}.`;
  }
  if (code === "action_blocked") {
    const reason = meta?.description ?? "You can’t sign in from here right now.";
    return meta?.traceId ? `${reason} Reference: ${meta.traceId}` : reason;
  }
  return WORDS[code] ?? longMessage ?? message;
}

/** Without an answer from Clerk, it was the connection. */
export function explainClerk(error: Error): string {
  const first = isClerkAPIResponseError(error) ? error.errors[0] : undefined;
  return first ? explainApiError(first) : "That didn’t go through. Check your connection.";
}

const hasCode = (error: Error | null, ...codes: string[]) =>
  error !== null && isClerkAPIResponseError(error) && codes.includes(error.errors[0]?.code ?? "");

/** The address was right, and nobody has an account with it yet. */
export const isNewPerson = (error: Error | null) => hasCode(error, "sign_up_if_missing_transfer");
/** In another tab, for example. */
export const isAlreadyIn = (error: Error | null) =>
  hasCode(error, "session_exists", "identifier_already_signed_in");
