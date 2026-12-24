import type { QueryClient } from "@tanstack/react-query";
import { notFound, useParams } from "@tanstack/react-router";

import { load } from "#/lib/load.ts";
import { personFeedQuery, type ProfileTab } from "#/lib/queries.ts";
import type { Me } from "#/shared/contract.ts";

import { ProfileFeed } from "./profile-feed.tsx";

interface LoaderArgs {
  context: { queryClient: QueryClient; me: Me };
  params: { handle: string };
}

/** Every tab of a profile is the same page with other posts. */
export const profileTab = (tab: ProfileTab) => ({
  loader: async ({ context: { queryClient, me }, params: { handle } }: LoaderArgs) => {
    // Nobody else can see what someone liked, so for them there is no such page.
    if (tab === "likes" && me.person?.handle !== handle) throw notFound();
    await load(queryClient.ensureInfiniteQueryData(personFeedQuery(handle, tab)));
  },
  component: function Tab() {
    const { handle } = useParams({ from: "/_app/$handle/_profile" });
    return <ProfileFeed handle={handle} tab={tab} />;
  },
});
