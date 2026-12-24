import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";

import { Notifications } from "#/features/notifications/notifications.tsx";
import { load, param, title } from "#/lib/load.ts";
import { notificationsQuery } from "#/lib/queries.ts";

const Search = z.object({ tab: param(z.literal("mentions")) });

export const Route = createFileRoute("/_app/_member/notifications")({
  validateSearch: Search,
  loaderDeps: ({ search }) => ({ tab: search.tab ?? ("all" as const) }),
  loader: ({ context: { queryClient }, deps: { tab } }) =>
    load(queryClient.ensureInfiniteQueryData(notificationsQuery(tab))),
  head: () => ({ meta: [title("Notifications")] }),
  component: Page,
});

function Page() {
  const { tab = "all" } = Route.useSearch();
  return <Notifications tab={tab} />;
}
