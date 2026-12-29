import type { AnyRouter } from "@tanstack/react-router";

import { pageKey, type Step } from "#/lib/history.ts";
import { createOutside } from "#/lib/outside.ts";

/* The browser finds the old place again with its Back button. For Home and its tabs, so does going there. */

const HOME = "/";

/** The entry in the history under which each home feed was read last, by address. */
const homeEntries = new Map<string, string>();
let lastFeed: string | undefined;
const lastFeedShown = createOutside();

export function watchHomes(router: AnyRouter) {
  router.subscribe("onBeforeLoad", ({ fromLocation }) => {
    if (fromLocation?.pathname !== HOME) return;
    homeEntries.set(fromLocation.href, pageKey(fromLocation));
    lastFeed = new URLSearchParams(fromLocation.searchStr).get("feed") ?? undefined;
    lastFeedShown.changed();
  });
}

/** Going to a home feed that was read before is a return to it. Where someone already is, it goes to the top. */
export function toHome(step: Step, here: string): Step {
  const page = homeEntries.get(step.path);
  if (page === undefined || step.path === here) return step;
  return { ...step, state: { page, ...step.state } };
}

/** The home feed that someone left last, for the way back to it. Undefined is the one for you. */
export const useLastFeed = () => lastFeedShown.useValue(() => lastFeed, undefined);
