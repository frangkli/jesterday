import type { AnyRouter } from "@tanstack/react-router";

import { pageKey } from "#/lib/history.ts";

/** Put it on what a page should start with when there is something above that. */
export const STARTS_HERE = { "data-starts-here": "" } as const;

/** For a page that the server wrote, before anything is drawn. A reload has gone back by then. */
export const START_HERE = `{
const here = document.currentScript.parentElement;
requestAnimationFrame(() => scrollY === 0 && here.scrollIntoView());
}`;

/** A page starts where it says, unless someone comes back to it. The router scrolls it first. */
export function watchStart(router: AnyRouter) {
  const visited = new Set<string>();
  router.subscribe("onRendered", ({ toLocation }) => {
    const key = pageKey(toLocation);
    if (visited.has(key) || scrollY > 0) return;
    visited.add(key);
    document
      .querySelector("[data-starts-here]")
      ?.scrollIntoView({ block: "start", behavior: "instant" });
  });
}
