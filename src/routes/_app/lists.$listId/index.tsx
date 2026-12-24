import { createFileRoute } from "@tanstack/react-router";

import { ListPage } from "#/features/lists/list-page.tsx";
import { load } from "#/lib/load.ts";
import { feedQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/lists/$listId/")({
  loader: ({ context: { queryClient }, params: { listId } }) =>
    load(queryClient.ensureInfiniteQueryData(feedQuery(`list:${listId}`))),
  component: Page,
});

function Page() {
  const { listId } = Route.useParams();
  return <ListPage key={listId} id={listId} />;
}
