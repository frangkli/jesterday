import { db } from "../db.ts";
import { env } from "../env.ts";
import { cleanUpHourly } from "../media/clean-up.ts";
import { BATCH, publishDue } from "./publish.ts";
import { tellSome } from "./tell.ts";

/** Longer than one round may take, however much the database makes us wait. */
const TOO_LATE_MS = 60_000;
let lastRound = Date.now();
/** False when posts have not gone out for a while, whatever the reason. */
export const isPublishing = () => Date.now() - lastRound < TOO_LATE_MS;

/** Returns a function that stops the loop and resolves once the batch in progress has committed. */
export function startPublisher() {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let running = tick();

  async function tick() {
    try {
      let isBusy: boolean;
      do {
        isBusy = (await publishDue(db())) === BATCH;
        lastRound = Date.now();
        // Between two rounds, so that no post waits until very many people have heard of another.
        isBusy = (await tellSome(db())) || isBusy;
      } while (isBusy && !stopped);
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
