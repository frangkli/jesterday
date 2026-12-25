import { useHydrated } from "@tanstack/react-router";

import { tabStorage } from "#/lib/storage.ts";

/**
 * What someone wrote on the welcome page before they had an account. It stays in this tab, also on
 * the way through X, and is waiting in the composer once they are in.
 */
const KEY = "kept-words";

export const keepWords = (words: string) => tabStorage.write(KEY, words);
export const dropKeptWords = () => tabStorage.remove(KEY);

/** Empty while the page is not alive yet, because the server can't know. */
export function useKeptWords() {
  const isAlive = useHydrated();
  return (isAlive && tabStorage.read(KEY)) || "";
}
