import { createFileRoute, Outlet } from "@tanstack/react-router";

import { scheduledQuery, suggestedQuery, trendsQuery } from "#/lib/queries.ts";
import { Frame, linksToParts, loadParts, useIsWelcome } from "#/shell/parts.ts";

/** Every page but those for signing in and setting up. */
export const Route = createFileRoute("/_app")({
  // Not in the loader, which nobody waits for when it runs again.
  beforeLoad: ({ context: { me }, location: { pathname } }) => loadParts(me, pathname),
  loader: ({ context: { queryClient, me } }) => {
    // For the side column. No page waits for these.
    if (me.person) void queryClient.prefetchQuery(scheduledQuery);
    void queryClient.prefetchQuery(suggestedQuery);
    void queryClient.prefetchQuery(trendsQuery);
  },
  head: ({ match: { context }, matches }) => ({
    links: linksToParts(context.me, matches.at(-1)?.pathname ?? ""),
  }),
  component: Page,
});

function Page() {
  return useIsWelcome() ? <Outlet /> : <Frame />;
}
