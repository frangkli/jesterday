import { createFileRoute, redirect } from "@tanstack/react-router";

import { ProfileTab } from "#/features/people/profile-tab.tsx";
import { load } from "#/lib/load.ts";
import { personFeedQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/$handle/_profile/likes")({
  loader: async ({ context: { queryClient, me }, params: { handle } }) => {
    // Nobody else can see what someone liked, so for them there is no such page.
    if (me.person?.handle !== handle)
      throw redirect({ to: "/$handle", params: { handle }, replace: true });
    await load(queryClient.ensureInfiniteQueryData(personFeedQuery(handle, "likes")));
  },
  component: () => <ProfileTab tab="likes" />,
});
