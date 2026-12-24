import { useSyncExternalStore } from "react";

const KEY = "recent-searches";
const MOST = 8;
const NONE: string[] = [];

const listeners = new Set<() => void>();
let current: string[] | undefined;

function read(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((item) => typeof item === "string") : NONE;
  } catch {
    // Not every browser allows it, and then there are none.
    return NONE;
  }
}

function write(searches: string[]) {
  current = searches;
  try {
    localStorage.setItem(KEY, JSON.stringify(searches));
  } catch {
    // They are still there until the page is closed.
  }
  for (const listener of listeners) listener();
}

const get = () => (current ??= read());

/** The latest first. Capitals make no difference to a search, so the same words are kept once. */
export const rememberSearch = (words: string) => {
  const isSame = (other: string) => other.toLowerCase() === words.toLowerCase();
  write([words, ...get().filter((other) => !isSame(other))].slice(0, MOST));
};
export const forgetSearch = (words: string) => write(get().filter((other) => other !== words));
export const forgetAllSearches = () => write(NONE);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What someone looked for on this device. It is never sent anywhere. */
export const useRecentSearches = () => useSyncExternalStore(subscribe, get, () => NONE);
