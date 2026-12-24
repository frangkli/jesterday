import type { QueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";

import { load } from "#/lib/load.ts";
import { personFeedQuery, type ProfileTab } from "#/lib/queries.ts";

import { ProfileFeed } from "./profile-feed.tsx";

interface LoaderArgs {
  context: { queryClient: QueryClient };
  params: { handle: string };
}

/** Every tab of a profile is the same page with other posts. */
export const profileTab = (tab: ProfileTab) => ({
  loader: ({ context: { queryClient }, params: { handle } }: LoaderArgs) =>
    load(queryClient.ensureInfiniteQueryData(personFeedQuery(handle, tab))),
  component: function Tab() {
    const { handle } = useParams({ from: "/_app/$handle/_profile" });
    return <ProfileFeed handle={handle} tab={tab} />;
  },
});
