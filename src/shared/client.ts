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
  /** Lets the server see which app versions are still in use, such as `ios/1.4.0`. */
  app?: string;
}

export function createApi({ origin, token, app }: Options): Api {
  return createORPCClient(
    new OpenAPILink(contract, {
      url: () => `${typeof origin === "string" ? origin : origin()}/api/v1`,
      headers: async () => {
        const session = await token?.();
        return {
          ...(session ? { authorization: `Bearer ${session}` } : {}),
          ...(app ? { "x-app": app } : {}),
        };
      },
    }),
  );
}

/** Stays connected until `signal` aborts. The server says `resync` first, so a gap is never missed. */
export async function watchLive(
  api: Api,
  onEvent: (event: LiveEvent) => void,
  signal: AbortSignal,
) {
  while (!signal.aborted) {
    try {
      for await (const event of await api.live(undefined, { signal })) onEvent(event);
    } catch {
      // Dropped, or the server is restarting. Try again below.
    }
    if (signal.aborted) return;
    await new Promise((resolve) => setTimeout(resolve, 500 + Math.random() * 1000));
  }
}
