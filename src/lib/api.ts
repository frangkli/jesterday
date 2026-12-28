import { createRouterClient, onError } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

// oxlint-disable eslint/no-restricted-imports -- Only in what the server runs.
import { router } from "#/server/api/router.ts";
import { hideFailure } from "#/server/errors.ts";
// oxlint-enable eslint/no-restricted-imports
import { type Api, createApi } from "#/shared/client.ts";

import { sessionToken } from "./session.ts";

/** While rendering on the server this calls the handlers directly. In the browser it goes over HTTP. */
const connect = createIsomorphicFn()
  .server((): Api =>
    createRouterClient(router, {
      context: () => ({ headers: getRequestHeaders() }),
      interceptors: [onError(hideFailure)],
    }),
  )
  .client(() => createApi({ origin: () => window.location.origin, token: sessionToken }));

export const api: Api = connect();
export const orpc = createTanstackQueryUtils(api);
