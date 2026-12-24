/** One line without control characters, or the invisible ones that turn text around or pad it. */
export const oneLine = (text: string) =>
  text
    .toWellFormed()
    .replaceAll(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, "")
    .replaceAll(/[\s\p{Cc}]+/gu, " ")
    .trim();
