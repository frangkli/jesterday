import { createFileRoute } from "@tanstack/react-router";

import { ListPage } from "#/features/lists/list-page.tsx";
import { load, orNotFound, title } from "#/lib/load.ts";
import { feedQuery, listQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/_member/lists/$listId")({
  loader: async ({ context: { queryClient }, params: { listId } }) => {
    const list = await orNotFound(queryClient.ensureQueryData(listQuery(listId)));
    await load(queryClient.ensureInfiniteQueryData(feedQuery(`list:${listId}`)));
    return { name: list.name };
  },
  head: ({ loaderData }) => ({ meta: [title(loaderData?.name ?? "List")] }),
  component: Page,
});

function Page() {
  const { listId } = Route.useParams();
  return <ListPage key={listId} id={listId} />;
}
