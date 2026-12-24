import { type QueryClient, useSuspenseQuery } from "@tanstack/react-query";

import { orpc } from "./api.ts";

export const meQuery = orpc.me.get.queryOptions({ staleTime: Number.POSITIVE_INFINITY });

/** Who is signed in, their numbers, and what this server can do. */
export const useMe = () => useSuspenseQuery(meQuery).data;

export const readMe = (client: QueryClient) => client.getQueryData(meQuery.queryKey);

/** The numbers beside Notifications and Scheduled are counted by the server. */
export const refreshMe = (client: QueryClient) =>
  client.invalidateQueries({ queryKey: meQuery.queryKey });
