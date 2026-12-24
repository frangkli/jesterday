import { createFileRoute, Outlet } from "@tanstack/react-router";

import { ListPeopleHeader } from "#/features/lists/list-people.tsx";

export const Route = createFileRoute("/_app/lists/$listId/_people")({ component: Page });

function Page() {
  const { listId } = Route.useParams();
  return (
    <>
      <ListPeopleHeader id={listId} />
      <Outlet />
    </>
  );
}
