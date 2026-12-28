import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";

import { readMe } from "./me.ts";

/** After this long nobody is waiting for the page itself any more. */
export const LATER_MS = 2_000;

/**
 * Pages come in files of their own. Once the first one is there, someone who is signed in gets the
 * others as well, so that they open at once, also without a connection.
 */
export function fetchPages(router: AnyRouter, client: QueryClient) {
  setTimeout(() => {
    if (!readMe(client)?.person) return;
    for (const route of Object.values(router.routesById))
      if (route.id.startsWith("/_app")) void router.loadRouteChunk(route);
  }, LATER_MS);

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
