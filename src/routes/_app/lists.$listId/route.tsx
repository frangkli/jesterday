import { createFileRoute } from "@tanstack/react-router";

import { orNotFound, title } from "#/lib/load.ts";
import { listQuery } from "#/lib/queries.ts";

/** A list can be shared, so it also opens for someone who isn't signed in. */
export const Route = createFileRoute("/_app/lists/$listId")({
  loader: async ({ context: { queryClient }, params: { listId } }) => {
    const { name } = await orNotFound(queryClient.ensureQueryData(listQuery(listId)));
    return { name };
  },
  head: ({ loaderData }) => ({ meta: [title(loaderData?.name ?? "Not found")] }),
});
