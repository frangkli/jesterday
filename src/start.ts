import { createIsomorphicFn, createStart } from "@tanstack/react-start";

import { sessionMiddleware } from "./server/auth/clerk.ts";

const requestMiddleware = createIsomorphicFn()
  .server(sessionMiddleware)
  .client(() => []);

export const startInstance = createStart(() => ({ requestMiddleware: requestMiddleware() }));
