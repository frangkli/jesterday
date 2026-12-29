import { sql } from "kysely";

import { connect, db } from "../db.ts";
import { env } from "../env.ts";
import { logFailure } from "../errors.ts";
import { cleanUpHourly } from "../media/clean-up.ts";
import { BATCH, publishDue } from "./publish.ts";
import { tellSome } from "./tell.ts";

/** Longer than one round may take, and than a post that failed is left alone. */
const TOO_LATE_MS = 120_000;
/** So many late posts can't all be at fault themselves. */
const TOO_MANY = 20;
let lastRound = 0;

/**
 * Whether posts go out, and how many are late, whichever process should have sent them. The log says
 * which and why. A few alone don't make the site unwell: nobody could start a version that repairs
 * them.
 */
export async function howPublishingGoes() {
  const late = await db()
    .selectFrom("posts")
    .select("id")
    .where("publishedAt", "is", null)
    .where("dueAt", "<", sql<Date>`now() - make_interval(secs => ${TOO_LATE_MS / 1000})`)
    .limit(TOO_MANY)
    .execute();
  const isWell = Date.now() - lastRound < TOO_LATE_MS && late.length < TOO_MANY;
  return { isWell, late: late.length };
}

/** Returns a function that stops the loop and resolves once the batch in progress has committed. */
export function startPublisher() {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  // Connections of its own, so that posts go out on time however many people are asking for pages.
  const own = connect(env().DATABASE_URL, 2);
  let running = tick();

  async function tick() {
    try {
      let isBusy: boolean;
      do {
        isBusy = (await publishDue(own)) === BATCH;
        lastRound = Date.now();
        // Between two rounds, so that no post waits until very many people have heard of another.
        isBusy = (await tellSome(own)) || isBusy;
      } while (isBusy && !stopped);
    } catch (error) {
      logFailure("[publisher]", error);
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
