import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { ErrorPage, NotFoundPage, PendingPage } from "#/features/errors/page-error.tsx";
import { changeSteps, forgetLayers, pageKey } from "#/lib/history.ts";
import { fromLayer, watchLayers } from "#/lib/layers.ts";

import { fetchPages } from "./lib/fetch-pages.ts";
import { watchPresses } from "./lib/pressed.ts";
import { createQueryClient } from "./lib/query-client.ts";
import { rememberPlace, returnToPlace } from "./lib/session.ts";
import { transitionTypes, watchTransitions } from "./lib/transitions.ts";
import { routeTree } from "./routeTree.gen";
import { watchFocus } from "./state/focus.ts";
import { toHome, watchHomes } from "./state/homes.ts";
import { watchStart } from "./state/start.ts";

export function getRouter() {
  const isBrowser = typeof window !== "undefined";
  if (isBrowser) {
    // A new router reads the entry of the history we are on, so these come before it.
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
    changeSteps(router.history, (step) => fromLayer(toHome(step, router.latestLocation.href)));
    fetchPages(router, queryClient);
    watchPresses(router);
    rememberPlace(router);
    // Each of these looks at what the one before did to a new page, and all of them at where the
    // router scrolled it: to where it starts, then the keyboard to a row, then that row moves there.
    watchStart(router);
    watchFocus(router);
    watchTransitions(router);
  }
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
