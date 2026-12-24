import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { startBackground } from "./server/lifecycle.ts";

void startBackground();

export default createServerEntry({ fetch: (request) => handler.fetch(request) });
