import { ORPCError } from "@orpc/server";
import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import { createServerEntry } from "@tanstack/react-start/server-entry";

import { logFailure } from "./server/errors.ts";
import { finish } from "./server/http.ts";
import { startBackground } from "./server/lifecycle.ts";
import { isStopping } from "./server/live.ts";

void startBackground();

const start = createStartHandler((page) => {
  const { nonce } = page.router.options.ssr ?? {};
  // Only the scripts we wrote into the page run, and what they load. Nobody can show it inside theirs.
  page.responseHeaders.set(
    "content-security-policy",
    `script-src 'nonce-${nonce}' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
  );
  return defaultStreamHandler(page);
});

/** Which kind of address. All of it could have the name of a person in it, or the key of a file. */
const KIND = /^\/(api\/\w+|media|health)\b/;

async function handle(request: Request) {
  try {
    return await start(request);
  } catch (error) {
    if (request.signal.aborted) throw error;
    const kind = KIND.exec(new URL(request.url).pathname)?.[0];
    // What the API refused has been logged by then.
    const message =
      error instanceof ORPCError
        ? error.message
        : logFailure(`${request.method} ${kind ?? "a page"}`, error);
    return kind
      ? Response.json({ message }, { status: 500 })
      : new Response(message, { status: 500 });
  }
}

export default createServerEntry({
  fetch: async (request) => {
    // Someone who leaves before their page is written is no error, and with a status nobody logs one.
    const { signal } = request;
    signal.addEventListener("abort", () => Object.assign(Object(signal.reason), { status: 499 }));
    const response = finish(request, await handle(request));
    // A proxy keeps its connections, and we can only stop once nobody has one. A stream is the last
    // thing on its own, because it may end when we stop.
    if (isStopping() || response.headers.get("content-type") === "text/event-stream")
      response.headers.set("connection", "close");
    return response;
  },
});
