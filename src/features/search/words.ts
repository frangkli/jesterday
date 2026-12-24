/**
 * The words that someone looks for, without what only narrows it down, such as `from:` and
 * `-without`. Posts mark them. Tags are links already, and stand out by themselves.
 */
export const wordsIn = (query: string) =>
  (query.match(/-?"[^"]*"?|[^\s"]+/g) ?? [])
    .filter((word) => !/^(-|#|(from|since|until|filter):)/i.test(word) && word !== "OR")
    .map((word) => word.replaceAll('"', "").trim())
    .filter(Boolean);

/** A search for one tag and nothing else, such as "#birdcount". */
export const isTag = (query: string) => /^#[^\s#]+$/.test(query);
