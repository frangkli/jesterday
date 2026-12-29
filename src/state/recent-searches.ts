import * as z from "zod/mini";

import { useMe } from "#/lib/me.ts";
import { createOutside } from "#/lib/outside.ts";
import { deviceStorage } from "#/lib/storage.ts";

const MOST_SEARCHES = 8;
const NO_SEARCHES: string[] = [];

const searchesShown = createOutside();
/** By the name they are kept under. */
const searchesByName = new Map<string, string[]>();

function readSearches(name: string): string[] {
  const kept =
    searchesByName.get(name) ?? deviceStorage.readAs(z.array(z.string()), name) ?? NO_SEARCHES;
  searchesByName.set(name, kept);
  return kept;
}

/** What someone looked for on this device, the latest first. It is never sent anywhere. */
export function useRecentSearches() {
  const name = `recent-searches ${useMe().person?.id ?? "nobody"}`;
  const searches = searchesShown.useValue(() => readSearches(name), NO_SEARCHES);
  const set = (next: string[]) => {
    searchesByName.set(name, next);
    deviceStorage.write(name, JSON.stringify(next));
    searchesShown.changed();
  };
  const without = (words: string) =>
    // Capitals make no difference to a search, so the same words are kept once.
    readSearches(name).filter((other) => other.toLowerCase() !== words.toLowerCase());
  return {
    searches,
    remember: (words: string) => set([words, ...without(words)].slice(0, MOST_SEARCHES)),
    forget: (words: string) => set(without(words)),
    forgetAll: () => set(NO_SEARCHES),
  };
}
