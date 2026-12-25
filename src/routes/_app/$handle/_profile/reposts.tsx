import { createFileRoute } from "@tanstack/react-router";

import { ProfileTab } from "#/features/people/profile-tab.tsx";
import { load } from "#/lib/load.ts";
import { personFeedQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/$handle/_profile/reposts")({
  loader: ({ context: { queryClient }, params: { handle } }) =>
    load(queryClient.ensureInfiniteQueryData(personFeedQuery(handle, "reposts"))),
  component: () => <ProfileTab tab="reposts" />,
});
