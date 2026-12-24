import { createFileRoute } from "@tanstack/react-router";

import { MutedPeople } from "#/features/settings/muted-and-blocked.tsx";
import { load, title } from "#/lib/load.ts";
import { mutedQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/_member/settings/muted")({
  loader: ({ context: { queryClient } }) => load(queryClient.ensureInfiniteQueryData(mutedQuery)),
  head: () => ({ meta: [title("Muted people")] }),
  component: MutedPeople,
});
