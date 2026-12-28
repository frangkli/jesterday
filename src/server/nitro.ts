import { defineServerEntry } from "nitro";
import { fetchService } from "nitro/services";

import { envOrExit } from "./env.ts";

envOrExit();

/** Nitro loads the app on the first request. Load it at boot, so publishing does not wait for a visitor. */
queueMicrotask(() => void fetchService("ssr", "http://localhost/health").catch(console.error));

// The log has nowhere to go once whoever started us is gone. Nitro would log that the write failed,
// which fails as well, and so on without end.
for (const log of [process.stdout, process.stderr])
  log.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EPIPE") process.exit(1);
  });

// The log names our own files then, and not the built ones. The app loads after this.
process.setSourceMapsEnabled(true);

export default defineServerEntry({
  // Set explicitly: the default is off when CI is set, and Railway's image sets CI=true at run time.
  gracefulShutdown: { gracefulTimeout: 25 },
});
