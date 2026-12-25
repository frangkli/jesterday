import { createFileRoute } from "@tanstack/react-router";

import { ProfileTab } from "#/features/people/profile-tab.tsx";
import { load } from "#/lib/load.ts";
import { personFeedQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/$handle/_profile/")({
  loader: ({ context: { queryClient }, params: { handle } }) =>
    load(queryClient.ensureInfiniteQueryData(personFeedQuery(handle, "posts"))),
  component: () => <ProfileTab tab="posts" />,
});
