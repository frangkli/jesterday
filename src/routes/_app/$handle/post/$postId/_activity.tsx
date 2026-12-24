import { createFileRoute, Outlet } from "@tanstack/react-router";

import { ActivityHeader } from "#/features/post/activity.tsx";

/** Who reposted and quoted a post. Who liked it is only for its author. */
export const Route = createFileRoute("/_app/$handle/post/$postId/_activity")({
  component: Page,
});

function Page() {
  const { postId } = Route.useParams();
  return (
    <>
      <ActivityHeader id={postId} />
      <Outlet />
    </>
  );
}
