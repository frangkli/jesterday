import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import { createServerEntry } from "@tanstack/react-start/server-entry";

import { finish } from "./server/http.ts";
import { startBackground } from "./server/lifecycle.ts";

void startBackground();

const handle = createStartHandler((page) => {
  const { nonce } = page.router.options.ssr ?? {};
  // Only the scripts we wrote into the page run, and what they load. Nobody can show it inside theirs.
  page.responseHeaders.set(
    "content-security-policy",
    `script-src 'nonce-${nonce}' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
  );
  return defaultStreamHandler(page);
});

export default createServerEntry({
  fetch: async (request) => {
    // Someone who leaves before their page is written is no error, and with a status nobody logs one.
    const { signal } = request;
    signal.addEventListener("abort", () => Object.assign(Object(signal.reason), { status: 499 }));
    return finish(request, await handle(request));
  },
});
