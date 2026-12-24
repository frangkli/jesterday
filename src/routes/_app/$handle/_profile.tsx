import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { PendingProfile } from "#/features/people/pending.tsx";
import { ProfileHeader } from "#/features/people/profile-header.tsx";
import { orNotFound, title } from "#/lib/load.ts";
import { profileQuery } from "#/lib/queries.ts";
import { MissingPerson } from "#/shell/page-error.tsx";

/** What stays the same on every tab of someone's profile. */
export const Route = createFileRoute("/_app/$handle/_profile")({
  loader: async ({ context: { queryClient }, params, location }) => {
    const { handle, name } = await orNotFound(
      queryClient.ensureQueryData(profileQuery(params.handle)),
    );
    // Handles are written one way, whichever way they were typed.
    if (handle !== params.handle)
      throw redirect({ href: location.href.replace(params.handle, handle), replace: true });
    return { name };
  },
  head: ({ loaderData, params: { handle } }) => ({
    meta: [title(loaderData ? `${loaderData.name} (@${handle})` : "Not found")],
  }),
  component: Page,
  pendingComponent: PendingProfile,
  notFoundComponent: MissingPerson,
});

function Page() {
  const { handle } = Route.useParams();
  return (
    <>
      <ProfileHeader key={handle} handle={handle} />
      <Outlet />
    </>
  );
}
