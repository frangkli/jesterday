import { createFileRoute, redirect } from "@tanstack/react-router";

import { peopleIn } from "#/features/post/people-in.ts";
import { findPost } from "#/lib/cache.ts";
import { loadWhole, orNotFound, title, withHandle } from "#/lib/load.ts";
import { postQuery, profileQuery } from "#/lib/queries.ts";
import { canonical, sharedPost, shareTags } from "#/lib/share.ts";
import type { Post } from "#/shared/contract.ts";

/** "Marta Ruiz: “just found out thanksgiving is at my place…”" */
function titleOf({ author, parts }: Post) {
  const words = parts[0]?.text.replaceAll(/\s+/g, " ") ?? "";
  const start = words.length > 60 ? `${words.slice(0, 60).trimEnd()}…` : words;
  return start ? `${author.name}: “${start}”` : `Post by ${author.name}`;
}

/** One post, and the lists of what people did with it. */
export const Route = createFileRoute("/_app/$handle/post/$postId")({
  loader: async ({ context: { queryClient, me }, params: { handle, postId }, location }) => {
    const query = postQuery(postId);
    const known = import.meta.env.SSR ? undefined : findPost(queryClient, postId);
    // The list you came from had it, so it is on screen at once. What it leads to follows. A reply
    // waits, because the conversation above it would push it down, and so does a long thread, of
    // which lists only have the start.
    if (known?.kind === "post" && known.parts.length === known.partCount)
      queryClient.setQueryData(query.queryKey, (cached) => cached ?? { post: known, above: [] }, {
        updatedAt: queryClient.getQueryState(query.queryKey)?.dataUpdatedAt ?? 0,
      });
    const { post } = await orNotFound(queryClient.ensureQueryData(query));
    if (post.author.handle !== handle)
      throw redirect({ href: withHandle(location.href, post.author.handle), replace: true });
    // For the side column, where they stand from the start. The replies take as long.
    await loadWhole(
      ...peopleIn(post, me.person).map((person) =>
        queryClient.ensureQueryData(profileQuery(person.handle)),
      ),
    );
    return { title: titleOf(post), shared: sharedPost(post) };
  },
  head: ({ loaderData, params: { handle, postId } }) =>
    loaderData
      ? {
          meta: [title(loaderData.title), ...shareTags(loaderData.shared)],
          links: [canonical(`/${handle}/post/${postId}`)],
        }
      : { meta: [title("Not found")] },
});
