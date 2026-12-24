import type { QueryClient } from "@tanstack/react-query";
import { redirect, useHydrated, useParams } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";

import { load } from "#/lib/load.ts";
import { personFeedQuery, type ProfileTab } from "#/lib/queries.ts";
import type { Me } from "#/shared/contract.ts";

import { ProfileFeed } from "./profile-feed.tsx";

interface LoaderArgs {
  context: { queryClient: QueryClient; me: Me };
  params: { handle: string };
}

/** The bar with the name and the one with the tabs, which stay at the top. */
const BARS = 104;

/** Every tab of a profile is the same page with other posts. */
export const profileTab = (tab: ProfileTab) => ({
  loader: async ({ context: { queryClient, me }, params: { handle } }: LoaderArgs) => {
    // Nobody else can see what someone liked, so for them there is no such page.
    if (tab === "likes" && me.person?.handle !== handle)
      throw redirect({ to: "/$handle", params: { handle }, replace: true });
    await load(queryClient.ensureInfiniteQueryData(personFeedQuery(handle, tab)));
  },
  component: function Tab() {
    const { handle } = useParams({ from: "/_app/$handle/_profile" });
    const box = useRef<HTMLDivElement>(null);
    // False on the page that the server wrote, which may have been scrolled to where it was before.
    const [isLater] = useState(useHydrated());
    // Another tab starts at its first post. When the tabs are still in sight, nothing moves.
    useLayoutEffect(() => {
      if (!isLater) return;
      const top = (box.current?.getBoundingClientRect().top ?? 0) - BARS;
      if (top < 0) scrollBy({ top, behavior: "instant" });
    }, [isLater]);
    return (
      // Always tall enough for the tabs to stay at the top, however little is in it.
      <div ref={box} className="min-h-[calc(100dvh-104px)]">
        <ProfileFeed handle={handle} tab={tab} />
      </div>
    );
  },
});
