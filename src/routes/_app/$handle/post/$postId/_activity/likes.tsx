import { createFileRoute, notFound } from "@tanstack/react-router";

import { PostPeople } from "#/features/post/activity.tsx";
import { load } from "#/lib/load.ts";
import { postPeopleQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/$handle/post/$postId/_activity/likes")({
  loader: async ({ context: { queryClient, me }, params: { handle, postId } }) => {
    // Who liked it is only for its author.
    if (me.person?.handle !== handle) throw notFound();
    await load(queryClient.ensureInfiniteQueryData(postPeopleQuery(postId, "likes")));
  },
  component: () => <PostPeople what="likes" />,
});
