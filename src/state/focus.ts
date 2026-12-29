import type { AnyRouter } from "@tanstack/react-router";

import { pageKey } from "#/lib/history.ts";

interface Row {
  post: string;
  /** Whether the keyboard was used to get there, which shows a ring. */
  ring: boolean;
}

/**
 * Another page takes the keyboard along, or it would stay in the navigation or be nowhere. Coming
 * back puts it on the post you left the page by. Otherwise it goes to where the page begins, unless
 * something on it has it already, such as a field or the tab that was pressed.
 */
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
    if (!fromLocation || pageKey(fromLocation) === pageKey(toLocation)) return;
    const left = rows.get(pageKey(toLocation));
    const row = left && document.querySelector<HTMLElement>(`[data-row][data-post="${left.post}"]`);
    if (row) row.focus({ preventScroll: true, focusVisible: left.ring });
    else if (fromLocation.pathname !== toLocation.pathname) focusMain();
  });
}

function focusMain() {
  const main = document.querySelector("main");
  if (!main || main.contains(document.activeElement)) return;
  // Only for now. Otherwise every click beside something would bring the keyboard here.
  main.tabIndex = -1;
  main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
  main.focus({ preventScroll: true });
}
