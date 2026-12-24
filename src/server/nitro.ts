import { defineServerEntry } from "nitro";
import { fetchService } from "nitro/services";

/** Nitro loads the app on the first request. Load it at boot, so publishing does not wait for a visitor. */
queueMicrotask(() => void fetchService("ssr", "http://localhost/health").catch(console.error));

export default defineServerEntry({
  // Set explicitly: the default is off when CI is set, and Railway's image sets CI=true at run time.
  gracefulShutdown: { gracefulTimeout: 25 },
});
