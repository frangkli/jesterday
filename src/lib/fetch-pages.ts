import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";

import { readMe } from "./me.ts";

/** After this long nobody is waiting for the page itself any more. */
const LATER_MS = 2_000;
/** Asking for all of them at once would hold up a phone for as long as it takes to notice. */
const APART_MS = 20;

/**
 * Pages come in files of their own. Once the first one is there, everyone gets the parts that most
 * others are made of, and someone who is signed in gets all pages, so that they open at once, also
 * without a connection.
 */
export function fetchPages(
  router: AnyRouter,
  client: QueryClient,
  parts: { preload?: () => Promise<void> | undefined }[],
) {
  setTimeout(() => {
    for (const part of parts) void part.preload?.();
  }, LATER_MS);
  const pages = Object.values(router.routesById).filter(({ id }) => id.startsWith("/_app"));
  for (const [index, page] of pages.entries())
    setTimeout(
      () => {
        if (readMe(client)?.person) void router.loadRouteChunk(page);
      },
      LATER_MS + index * APART_MS,
    );

  // When one doesn't come, the router loads the site again, in case there is a newer one. Without a
  // connection that ends on the browser's own page, and ours says what is going on.
  addEventListener("vite:preloadError", (event) => {
    if (navigator.onLine) return;
    event.preventDefault();
    isIncomplete = true;
  });
}

let isIncomplete = false;
/** Whether a page is missing. Browsers don't ask for it twice, so the site has to be loaded again. */
export const lacksPage = () => isIncomplete;
