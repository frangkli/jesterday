import type { Part } from "#/shared/contract.ts";
import { parseEntities } from "#/shared/text.ts";

import { plainWords } from "./words.ts";

/** An address at the very end that has a card of its own doesn't need to be read twice. */
export function withoutLink({ text, link }: Part) {
  const last = link && parseEntities(text).at(-1);
  return last?.type === "url" && last.end === text.trimEnd().length
    ? text.slice(0, last.start).trimEnd()
    : text;
}

/** What someone wrote, as plain text. For where nothing in it can be pressed, such as a quote. */
export function PartWords({ part }: { part: Part | undefined }) {
  if (!part) return null;
  // Every second piece is a handle or a tag, in its own direction as in the whole post.
  return plainWords(withoutLink(part) || part.text, part.media)
    .split(/(\B[@#$]\w+)/)
    .map((piece, index) =>
      // oxlint-disable-next-line react/no-array-index-key -- They never change places.
      index % 2 === 0 ? piece : <bdi key={index}>{piece}</bdi>,
    );
}
