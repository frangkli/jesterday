import { startBus } from "./bus.ts";
import { closeStreams, openStreams } from "./live.ts";
import { startPublisher } from "./posts/publisher.ts";

declare global {
  // Global because in dev an edit runs these modules again in the same process.
  var stopBackground: (() => Promise<void>) | undefined;
}

/**
 * Background work for this server process. Call it from src/server.ts and never from a Nitro plugin:
 * Nitro bundles plugins separately, so a plugin gets its own copy of every module and its own state.
 */
export async function startBackground() {
  if (globalThis.stopBackground) {
    await globalThis.stopBackground();
    openStreams();
  } else {
    process.once("SIGTERM", () => void globalThis.stopBackground?.());
    process.once("SIGINT", () => void globalThis.stopBackground?.());
  }
  const stops = [startBus(), startPublisher()];
  globalThis.stopBackground = async () => {
    // The server waits for open responses, and an event stream never ends by itself.
    closeStreams();
    await Promise.all(stops.map((stop) => stop()));
  };
}
