import type { AnyRouter } from "@tanstack/react-router";

import { pageKey } from "#/lib/layers.ts";

interface Row {
  post: string;
  /** Whether the keyboard was used to get there, which shows a ring. */
  ring: boolean;
}

/** Coming back to a page puts the keyboard on the post you left it by. */
export function watchFocus(router: AnyRouter) {
  const rows = new Map<string, Row>();
  router.subscribe("onBeforeLoad", ({ fromLocation }) => {
    if (!fromLocation) return;
    const focused = document.activeElement;
    const post = focused?.closest<HTMLElement>("[data-row]")?.dataset.post;
    if (focused && post)
      rows.set(pageKey(fromLocation), { post, ring: focused.matches(":focus-visible") });
  });
  router.subscribe("onRendered", ({ fromLocation, toLocation }) => {
    const row = rows.get(pageKey(toLocation));
    if (!row || !fromLocation || pageKey(fromLocation) === pageKey(toLocation)) return;
    document
      .querySelector<HTMLElement>(`[data-row][data-post="${row.post}"]`)
      ?.focus({ preventScroll: true, focusVisible: row.ring });
  });
}
