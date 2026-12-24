import { createFileRoute, Outlet } from "@tanstack/react-router";

import { PostPage } from "#/features/post/post-page.tsx";
import { load } from "#/lib/load.ts";
import { repliesQuery } from "#/lib/queries.ts";

/** The post itself. A photo opened by its address lies over it. */
export const Route = createFileRoute("/_app/$handle/post/$postId/_page")({
  loader: ({ context: { queryClient }, params: { postId } }) =>
    load(queryClient.ensureInfiniteQueryData(repliesQuery(postId, "relevant"))),
  component: Page,
});

function Page() {
  const { postId } = Route.useParams();
  return (
    <>
      <PostPage key={postId} id={postId} />
      <Outlet />
    </>
  );
}
