import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { rememberClicks } from "./lib/early-clicks.ts";
import { fetchPages } from "./lib/fetch-pages.ts";
import { createQueryClient } from "./lib/query-client.ts";
import { rememberPlace, returnToPlace } from "./lib/session.ts";
import { transitionTypes, watchTransitions } from "./lib/transitions.ts";
import { routeTree } from "./routeTree.gen";
import { ErrorPage, NotFoundPage, PendingPage } from "./shell/page-error.tsx";
import { watchFocus } from "./state/focus.ts";
import { watchHomes } from "./state/homes.ts";
import { forgetLayers, pageKey, watchLayers } from "./state/layers.ts";
import { watchStart } from "./state/start.ts";

export function getRouter() {
  const isBrowser = typeof window !== "undefined";
  if (isBrowser) {
    rememberClicks();
    forgetLayers();
    returnToPlace();
  }
  const queryClient = createQueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    // What a loader asks for is cached by Query, which knows how old it is.
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 200,
    defaultPendingMinMs: 300,
    defaultPendingComponent: PendingPage,
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
    scrollRestoration: true,
    getScrollRestorationKey: pageKey,
    defaultViewTransition: { types: transitionTypes },
    // Marks our own scripts, see src/server.ts. The browser reads it from the page.
    ssr: isBrowser ? undefined : { nonce: crypto.randomUUID() },
  });
  if (isBrowser) {
    watchLayers(router);
    watchHomes(router);
    fetchPages(router, queryClient);
    watchStart(router);
    watchFocus(router);
    watchTransitions(router);
    rememberPlace(router);
  }
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
