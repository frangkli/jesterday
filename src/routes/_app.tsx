import { createFileRoute, Outlet, useChildMatches } from "@tanstack/react-router";

import { useTellWentOut } from "#/features/notifications/went-out.ts";
import { useOwnAddress } from "#/features/people/own-address.ts";
import { useLiveUpdates } from "#/lib/live.ts";
import { useMe } from "#/lib/me.ts";
import { scheduledQuery, suggestedQuery, trendsQuery } from "#/lib/queries.ts";
import { Aside } from "#/shell/aside.tsx";
import { Nav } from "#/shell/nav.tsx";
import { PhoneBar } from "#/shell/phone-bar.tsx";
import { useShortcuts } from "#/shell/shortcuts.tsx";

/** The frame around every page: where you can go on the left, what is next on the right. */
export const Route = createFileRoute("/_app")({
  loader: ({ context: { queryClient, me } }) => {
    // For the side column. No page waits for these.
    if (me.person) void queryClient.prefetchQuery(scheduledQuery);
    void queryClient.prefetchQuery(suggestedQuery);
    void queryClient.prefetchQuery(trendsQuery);
  },
  component: Frame,
});

/** Not on the welcome page, where nothing changes by itself. */
function Live() {
  useLiveUpdates();
  useTellWentOut();
  useOwnAddress();
  return null;
}

function Frame() {
  const { person } = useMe();
  // Not the address, which is already the next one while this page is still there.
  const isHome = useChildMatches({ select: ([page]) => page?.routeId === "/_app/" });
  useShortcuts();
  // Someone who doesn't know us yet reads the welcome page without distraction.
  if (!person && isHome) return <Outlet />;
  return (
    <>
      <Live />
      {/* First, like the navigation on a wide screen: nobody reaches the end of a feed. */}
      <PhoneBar />
      <div className="group/page page-grid min-h-dvh">
        <Nav />
        <main className="min-w-0 pb-24 outline-none max-tablet:pb-32">
          <Outlet />
        </main>
        <Aside />
      </div>
    </>
  );
}
