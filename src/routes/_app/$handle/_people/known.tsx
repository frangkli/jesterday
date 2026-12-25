import { createFileRoute } from "@tanstack/react-router";

import { Connections } from "#/features/people/connections.tsx";
import { load } from "#/lib/load.ts";
import { connectionsQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/$handle/_people/known")({
  loader: ({ context: { queryClient }, params: { handle } }) =>
    load(queryClient.ensureInfiniteQueryData(connectionsQuery(handle, "known"))),
  component: () => <Connections what="known" />,
});
