import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { MissingPerson } from "#/features/errors/page-error.tsx";
import { PendingProfile } from "#/features/people/pending.tsx";
import { ProfileHeader } from "#/features/people/profile-header.tsx";
import { orNotFound, title, withHandle } from "#/lib/load.ts";
import { profileQuery } from "#/lib/queries.ts";
import { canonical, sharedProfile, shareTags } from "#/lib/share.ts";

/** What stays the same on every tab of someone's profile. */
export const Route = createFileRoute("/_app/$handle/_profile")({
  loader: async ({ context: { queryClient }, params, location }) => {
    const profile = await orNotFound(queryClient.ensureQueryData(profileQuery(params.handle)));
    const { handle } = profile;
    // Handles are written one way, whichever way they were typed.
    if (handle !== params.handle)
      throw redirect({ href: withHandle(location.href, handle), replace: true });
    return sharedProfile(profile);
  },
  head: ({ loaderData: shared, params: { handle } }) =>
    shared
      ? {
          meta: [title(shared.title), ...shareTags(shared)],
          links: [canonical(`/${handle}`)],
        }
      : { meta: [title("Not found")] },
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
