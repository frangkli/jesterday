import { createFileRoute } from "@tanstack/react-router";

import { ListPeople } from "#/features/lists/list-people.tsx";
import { load } from "#/lib/load.ts";
import { listPeopleQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/lists/$listId/_people/members")({
  loader: ({ context: { queryClient }, params: { listId } }) =>
    load(queryClient.ensureInfiniteQueryData(listPeopleQuery(listId, "members"))),
  component: () => <ListPeople what="members" />,
});
