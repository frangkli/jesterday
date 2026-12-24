import { api } from "#/lib/api.ts";
import type { Person, Post } from "#/shared/contract.ts";
import { parseEntities, weightedLength } from "#/shared/text.ts";

/** One line that someone wrote a while ago and that is out by now. */
export interface Arrival {
  id: string;
  author: Person;
  text: string;
  writtenAt: string;
  publishedAt: string;
}

const MOST = 6;
/** Enough to say something, and about two lines on the welcome page. */
const LETTERS = { least: 16, most: 130 };

function toArrival({ id, author, parts, quote, sensitive, writtenAt, publishedAt }: Post) {
  const [part] = parts;
  const isOnlyWords = part && !part.media.length && !part.poll && !part.link && !quote;
  if (!isOnlyWords || parts.length > 1 || sensitive || !publishedAt) return [];
  const { text } = part;
  const letters = weightedLength(text);
  if (letters < LETTERS.least || letters > LETTERS.most || parseEntities(text).length > 0)
    return [];
  return [{ id, author, text, writtenAt, publishedAt }];
}

/** Short posts people like right now, one per person. The page also works without any. */
export async function loadArrivals(): Promise<Arrival[]> {
  try {
    const { rows } = await api.feeds.list({ name: "for-you" });
    const found = rows.flatMap((row) =>
      row.kind === "post" && !row.repostedBy ? toArrival(row.post) : [],
    );
    const isFirst = ({ author }: Arrival, index: number) =>
      found.findIndex((other) => other.author.id === author.id) === index;
    return found.filter(isFirst).slice(0, MOST);
  } catch {
    return [];
  }
}
