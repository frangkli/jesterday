import { useSyncExternalStore } from "react";

import { useMe } from "#/lib/me.ts";
import { deviceStorage } from "#/lib/storage.ts";

const MOST = 8;
const NONE: string[] = [];

const listeners = new Set<() => void>();
/** By the name they are kept under. */
const known = new Map<string, string[]>();

function read(name: string): string[] {
  const kept = known.get(name) ?? JSON.parse(deviceStorage.read(name) ?? "[]");
  known.set(name, kept);
  return kept;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What someone looked for on this device, the latest first. It is never sent anywhere. */
export function useRecentSearches() {
  const name = `recent-searches ${useMe().person?.id ?? "nobody"}`;
  const searches = useSyncExternalStore(
    subscribe,
    () => read(name),
    () => NONE,
  );
  const set = (next: string[]) => {
    known.set(name, next);
    deviceStorage.write(name, JSON.stringify(next));
    for (const listener of listeners) listener();
  };
  const without = (words: string) =>
    // Capitals make no difference to a search, so the same words are kept once.
    read(name).filter((other) => other.toLowerCase() !== words.toLowerCase());
  return {
    searches,
    remember: (words: string) => set([words, ...without(words)].slice(0, MOST)),
    forget: (words: string) => set(without(words)),
    forgetAll: () => set(NONE),
  };
}
