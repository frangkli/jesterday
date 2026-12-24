import { createFileRoute } from "@tanstack/react-router";

import { Scheduled } from "#/features/scheduled/scheduled.tsx";
import { load, title } from "#/lib/load.ts";
import { scheduledQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/_member/scheduled")({
  loader: ({ context: { queryClient } }) => load(queryClient.ensureQueryData(scheduledQuery)),
  head: () => ({ meta: [title("Scheduled")] }),
  component: Scheduled,
});
