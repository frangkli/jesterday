import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";

import { useMe } from "#/lib/me.ts";
import { scheduledQuery, suggestedQuery, trendsQuery } from "#/lib/queries.ts";
import { Aside } from "#/shell/aside.tsx";
import { Nav } from "#/shell/nav.tsx";
import { PhoneBar } from "#/shell/phone-bar.tsx";
import { useShortcuts } from "#/shell/shortcuts.tsx";

/** The frame around every page: where you can go on the left, what is next on the right. */
export const Route = createFileRoute("/_app")({
  loader: ({ context: { queryClient, me } }) => {
    if (!me.person) return;
    // For the side column. No page waits for these.
    void queryClient.prefetchQuery(scheduledQuery);
    void queryClient.prefetchQuery(suggestedQuery);
    void queryClient.prefetchQuery(trendsQuery);
  },
  component: Frame,
});

function Frame() {
  const { person } = useMe();
  const { pathname } = useLocation();
  useShortcuts();
  // Someone who doesn't know us yet reads the welcome page without distraction.
  if (!person && pathname === "/") return <Outlet />;
  return (
    <>
      <div className="page-grid min-h-dvh">
        <Nav />
        <main className="min-w-0 pb-24 max-tablet:pb-32">
          <Outlet />
        </main>
        <Aside />
      </div>
      <PhoneBar />
    </>
  );
}
