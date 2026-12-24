import { isBlank } from "#/shared/text.ts";

/**
 * One line, in the same form as the text of posts, without control characters or the invisible ones
 * that turn text around or pad it. Empty when nothing is left to see.
 */
export function oneLine(text: string) {
  const line = text
    .toWellFormed()
    .normalize("NFC")
    .replaceAll(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, "")
    .replaceAll(/[\s\p{Cc}]+/gu, " ")
    .trim();
  return isBlank(line) ? "" : line;
}
