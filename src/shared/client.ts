import { createORPCClient } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import type { JsonifiedClient } from "@orpc/openapi-client";
import { OpenAPILink } from "@orpc/openapi-client/fetch";

import { contract, type LiveEvent } from "./contract.ts";

export type Api = JsonifiedClient<ContractRouterClient<typeof contract>>;

interface Options {
  /** `https://example.com`, without a path. */
  origin: string | (() => string);
  /** A phone sends its session here. The website sends a cookie instead. */
  token?: () => Promise<string | null>;
  /** Where the reader's days begin and end, such as `Europe/Berlin`. The website has a cookie for it. */
  timeZone?: () => string;
  /** Lets the server see which app versions are still in use, such as `ios/1.4.0`. */
  app?: string;
}

export function createApi({ origin, token, timeZone, app }: Options): Api {
  return createORPCClient(
    new OpenAPILink(contract, {
      url: () => `${typeof origin === "string" ? origin : origin()}/api/v1`,
      headers: async () => {
        const session = await token?.();
        return {
          ...(session ? { authorization: `Bearer ${session}` } : {}),
          ...(timeZone ? { "x-time-zone": timeZone() } : {}),
          ...(app ? { "x-app": app } : {}),
        };
      },
    }),
  );
}

/** The longest wait before another try, more or less. */
const LONGEST_WAIT = 30_000;

/** Stays connected until `signal` aborts. The server says `resync` first, so a gap is never missed. */
export async function watchLive(
  api: Api,
  onEvent: (event: LiveEvent) => void,
  signal: AbortSignal,
) {
  let wait = 1000;
  while (!signal.aborted) {
    const started = Date.now();
    try {
      for await (const event of await api.live(undefined, { signal })) onEvent(event);
    } catch {
      // Dropped, or the server is restarting. Try again below.
    }
    if (signal.aborted) return;
    if (Date.now() - started > LONGEST_WAIT) wait = 1000;
    // By chance, or everyone who lost the same server would be back at the same moment.
    const pause = 500 + Math.random() * wait;
    await new Promise((resolve) => setTimeout(resolve, pause));
    wait = Math.min(wait * 2, LONGEST_WAIT);
  }
}
