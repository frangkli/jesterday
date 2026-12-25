import { type AnyRouter, useParams, useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";

import type { ProfileTab as ProfileTabName } from "#/lib/queries.ts";

import { ProfileFeed } from "./profile-feed.tsx";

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
export function ProfileTab({ tab }: { tab: ProfileTabName }) {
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
}
