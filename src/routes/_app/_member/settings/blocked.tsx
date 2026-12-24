import { createFileRoute } from "@tanstack/react-router";

import { BlockedPeople } from "#/features/settings/muted-and-blocked.tsx";
import { load, title } from "#/lib/load.ts";
import { blockedQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/_member/settings/blocked")({
  loader: ({ context: { queryClient } }) => load(queryClient.ensureInfiniteQueryData(blockedQuery)),
  head: () => ({ meta: [title("Blocked people")] }),
  component: BlockedPeople,
});
