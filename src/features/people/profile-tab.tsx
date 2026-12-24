import type { QueryClient } from "@tanstack/react-query";
import { type AnyRouter, redirect, useParams, useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";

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

const isTabOf = (handle: string, pathname: string) =>
  new RegExp(`^/${handle}(/(replies|reposts|media|likes))?$`).test(pathname);

/** True on the way from one tab to another, and not for someone who comes back, or reloads. */
function isSwitching(router: AnyRouter, handle: string) {
  const from = router.stores.resolvedLocation.get()?.pathname;
  return from !== undefined && from !== router.latestLocation.pathname && isTabOf(handle, from);
}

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
    const router = useRouter();
    const box = useRef<HTMLDivElement>(null);
    // Another tab starts at its first post. When the tabs are still in sight, nothing moves.
    useLayoutEffect(() => {
      const top = (box.current?.getBoundingClientRect().top ?? 0) - BARS;
      if (top < 0 && isSwitching(router, handle)) scrollBy({ top, behavior: "instant" });
    }, [router, handle]);
    return (
      // Always tall enough for the tabs to stay at the top, however little is in it.
      <div ref={box} className="min-h-[calc(100dvh-104px)]">
        <ProfileFeed handle={handle} tab={tab} />
      </div>
    );
  },
});
