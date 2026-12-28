import { sql } from "kysely";

import { db } from "../db.ts";
import { env } from "../env.ts";
import { cleanUpHourly } from "../media/clean-up.ts";
import { BATCH, publishDue } from "./publish.ts";
import { tellSome } from "./tell.ts";

/** Longer than one round may take, and than a post that failed is left alone. */
const TOO_LATE_MS = 120_000;
let lastRound = 0;

/**
 * Whether posts go out on time: no post is late, whichever process should have sent it, and this one
 * looked for them a moment ago. When that is false, the log says which post it is and why.
 */
export async function isPublishing() {
  const late = await db()
    .selectFrom("posts")
    .select("id")
    .where("publishedAt", "is", null)
    .where("dueAt", "<", sql<Date>`now() - make_interval(secs => ${TOO_LATE_MS / 1000})`)
    .limit(1)
    .executeTakeFirst();
  return !late && Date.now() - lastRound < TOO_LATE_MS;
}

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
