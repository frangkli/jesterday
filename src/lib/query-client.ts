import { ORPCError } from "@orpc/client";
import { MutationCache, QueryClient } from "@tanstack/react-query";

import { toast } from "./toast.ts";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** Said when it fails, such as "That didn’t get saved." */
      failed?: string;
    };
  }
}

/** The server answered, and asking again would get the same answer. */
export const isFinal = (error: unknown) => error instanceof ORPCError && error.status < 500;

/** What to tell someone. The server's own words when it refused, otherwise ours. */
export const explain = (error: unknown, fallback: string) =>
  isFinal(error) && error instanceof ORPCError && error.message ? error.message : fallback;

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Long enough to read something and come back to the same place.
        gcTime: 60 * 60_000,
        // Without a connection a page says so at once, and goes on when there is one again.
        networkMode: "always",
        refetchOnReconnect: true,
        // The server renders without what failed, and the browser asks again.
        retry: (failures, error) =>
          !import.meta.env.SSR && navigator.onLine && failures < 2 && !isFinal(error),
      },
      // Without a connection a change fails at once, and whoever made it hears about it. Otherwise it
      // would wait in the memory of the page, look like it was done, and go when the tab is closed.
      mutations: { networkMode: "always" },
    },
    mutationCache: new MutationCache({
      onError: (error, _variables, _result, { meta }) => {
        if (meta?.failed)
          toast(explain(error, `${meta.failed} Check your connection.`), undefined, "note");
      },
    }),
  });
