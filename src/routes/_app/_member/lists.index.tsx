import { createFileRoute } from "@tanstack/react-router";

import { Lists } from "#/features/lists/lists.tsx";
import { load, title } from "#/lib/load.ts";
import { joinedListsQuery, listsQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/_member/lists/")({
  loader: ({ context: { queryClient } }) =>
    load(queryClient.ensureQueryData(listsQuery), queryClient.ensureQueryData(joinedListsQuery)),
  head: () => ({ meta: [title("Lists")] }),
  component: Lists,
});
