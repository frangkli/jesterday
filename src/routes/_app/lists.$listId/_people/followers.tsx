import { createFileRoute } from "@tanstack/react-router";

import { listPeople } from "#/features/lists/list-people.tsx";

export const Route = createFileRoute("/_app/lists/$listId/_people/followers")(
  listPeople("followers"),
);
