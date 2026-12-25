import { parseQuery } from "#/shared/search.ts";

/**
 * The words that someone looks for, without what only narrows it down, such as `from:` and
 * `-without`. Posts mark them. Tags are links already, and stand out by themselves.
 */
export const wordsIn = (query: string) =>
  parseQuery(query)
    .words.filter((word) => !word.startsWith("-") && word !== "OR")
    .map((word) => word.replaceAll('"', "").trim())
    .filter(Boolean);

/** What could be a name: words, and nothing that only posts have. Empty when there is more to it. */
export function nameIn(query: string) {
  const words = wordsIn(query).join(" ");
  return words === query.replaceAll('"', "").trim() ? words : "";
}

/** A search for one tag and nothing else, such as "#birdcount". */
export const isTag = (query: string) => /^#[^\s#]+$/.test(query);
