import { createFileRoute } from "@tanstack/react-router";

import { PostPeople } from "#/features/post/activity.tsx";
import { load } from "#/lib/load.ts";
import { postPeopleQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/$handle/post/$postId/_activity/reposts")({
  loader: ({ context: { queryClient }, params: { postId } }) =>
    load(queryClient.ensureInfiniteQueryData(postPeopleQuery(postId, "reposts"))),
  component: () => <PostPeople what="reposts" />,
});
