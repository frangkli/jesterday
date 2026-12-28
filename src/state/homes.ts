import type { AnyRouter, HistoryState, RouterHistory } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";

import { pageKey } from "#/lib/layers.ts";

/* The browser finds the old place again with its Back button. For Home and its tabs, so does going there. */

const HOME = "/";

/** The entry in the history under which each home feed was read last, by address. */
const entries = new Map<string, string>();
let lastFeed: string | undefined;
const listeners = new Set<() => void>();

export function watchHomes(router: AnyRouter) {
  router.subscribe("onBeforeLoad", ({ fromLocation }) => {
    if (fromLocation?.pathname !== HOME) return;
    entries.set(fromLocation.href, pageKey(fromLocation));
    lastFeed = new URLSearchParams(fromLocation.searchStr).get("feed") ?? undefined;
    for (const listener of listeners) listener();
  });
  const history: RouterHistory = router.history;
  for (const how of ["push", "replace"] as const) {
    const go = history[how];
    history[how] = (path, state: HistoryState | undefined, options) => {
      const page = entries.get(path);
      // Going where someone already is means going to its top.
      const isReturn = page !== undefined && path !== router.latestLocation.href;
      go(path, isReturn ? { page, ...state } : state, options);
    };
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The home feed that someone left last, for the way back to it. Undefined is the one for you. */
export const useLastFeed = () =>
  useSyncExternalStore(
    subscribe,
    () => lastFeed,
    () => undefined,
  );
