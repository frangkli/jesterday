import { createFileRoute, Outlet } from "@tanstack/react-router";
import * as z from "zod/mini";

import { PostPage } from "#/features/post/post-page.tsx";
import { load, param } from "#/lib/load.ts";
import { repliesQuery } from "#/lib/queries.ts";

const Search = z.object({
  /** The order of the replies. Without it, the most relevant first. */
  replies: param(z.enum(["recent", "likes"])),
});

/** The post itself. A photo opened by its address lies over it. */
export const Route = createFileRoute("/_app/$handle/post/$postId/_page")({
  validateSearch: Search,
  loaderDeps: ({ search }) => ({ sort: search.replies }),
  loader: ({ context: { queryClient }, params: { postId }, deps: { sort } }) =>
    load(queryClient.ensureInfiniteQueryData(repliesQuery(postId, sort ?? "relevant"))),
  component: Page,
});

function Page() {
  const { postId } = Route.useParams();
  const { replies = "relevant" } = Route.useSearch();
  return (
    <>
      <PostPage key={postId} id={postId} sort={replies} />
      <Outlet />
    </>
  );
}
