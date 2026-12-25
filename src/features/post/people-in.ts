import { isGone } from "#/lib/cache.ts";
import type { Gone, Person, Post } from "#/shared/contract.ts";

const MOST = 3;

/** Who wrote a post, whom it quotes and who is in its photos, for beside its page. Not yourself. */
export function peopleIn(post: Post | Gone, me: Person | null): Person[] {
  if (isGone(post)) return [];
  const { author, quote, tagged } = post;
  const people = [author, ...(quote && !isGone(quote) ? [quote.author] : []), ...tagged];
  return [...new Map(people.map((person) => [person.id, person])).values()]
    .filter(({ id }) => id !== me?.id)
    .slice(0, MOST);
}
