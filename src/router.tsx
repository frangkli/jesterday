import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { ErrorPage, NotFoundPage, PendingPage } from "#/features/errors/page-error.tsx";
import { changeSteps, forgetLayers, placeKey, watchPlaces } from "#/lib/history.ts";
import { fromLayer, watchLayers } from "#/lib/layers.ts";

import { fetchPages } from "./lib/fetch-pages.ts";
import { readMe } from "./lib/me.ts";
import { watchPresses } from "./lib/pressed.ts";
import { createQueryClient } from "./lib/query-client.ts";
import { rememberPlace, returnToPlace } from "./lib/session.ts";
import { transitionTypes, watchTransitions } from "./lib/transitions.ts";
import { routeTree } from "./routeTree.gen";
import { Frame, Home, loadParts } from "./shell/parts.ts";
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
    getScrollRestorationKey: placeKey,
    defaultViewTransition: { types: transitionTypes },
    // Marks our own scripts, see src/server.ts. The browser reads it from the page.
    ssr: isBrowser ? undefined : { nonce: crypto.randomUUID() },
  });
  if (isBrowser) {
    watchPlaces(router);
    watchLayers(router);
    watchHomes(router);
    changeSteps(router.history, (step) => fromLayer(toHome(step, router.latestLocation.href)));
    fetchPages(router, queryClient, [Frame, Home]);
    watchPresses(router);
    rememberPlace(router);
    // They hear of a new page after the router has scrolled it. The last one has to be last: which post
    // moves there depends on where the other two scrolled the page and put the keyboard.
    watchStart(router);
    watchFocus(router);
    watchTransitions(router);
  }
  setupRouterSsrQueryIntegration({ router, queryClient });
  if (isBrowser) {
    const { hydrate } = router.options;
    router.options.hydrate = async (state) => {
      await hydrate?.(state);
      // Before React starts, or a press could come to a part that it can't bring alive yet, and be lost.
      const me = readMe(queryClient);
      if (me) await loadParts(me, router.history.location.pathname);
    };
  }
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
