import { db } from "../db.ts";
import { env } from "../env.ts";
import { cleanUpHourly } from "../media/upload.ts";
import { BATCH, publishDue } from "./publish.ts";

/** Returns a function that stops the loop and resolves once the batch in progress has committed. */
export function startPublisher() {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let running = tick();

  async function tick() {
    try {
      while (!stopped && (await publishDue(db())) === BATCH);
    } catch (error) {
      console.error("[publisher]", error);
    }
    if (stopped) return;
    cleanUpHourly(db());
    timer = setTimeout(() => {
      running = tick();
    }, env().PUBLISH_EVERY_MS);
  }

  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
