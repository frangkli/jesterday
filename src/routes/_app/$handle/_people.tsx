import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { MissingPerson } from "#/features/errors/page-error.tsx";
import { ConnectionsHeader } from "#/features/people/connections.tsx";
import { PendingPeople } from "#/features/people/pending.tsx";
import { orNotFound, title, withHandle } from "#/lib/load.ts";
import { profileQuery } from "#/lib/queries.ts";

/** Who follows someone, whom they follow, and which of them you know. */
export const Route = createFileRoute("/_app/$handle/_people")({
  loader: async ({ context: { queryClient }, params, location }) => {
    const { handle, name } = await orNotFound(
      queryClient.ensureQueryData(profileQuery(params.handle)),
    );
    if (handle !== params.handle)
      throw redirect({ href: withHandle(location.href, handle), replace: true });
    return { name };
  },
  head: ({ loaderData }) => ({
    meta: [title(loaderData ? `People ${loaderData.name} knows` : "Not found")],
  }),
  component: Page,
  pendingComponent: PendingPeople,
  notFoundComponent: MissingPerson,
});

function Page() {
  const { handle } = Route.useParams();
  return (
    <>
      <ConnectionsHeader handle={handle} />
      <Outlet />
    </>
  );
}
