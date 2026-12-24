import { createFileRoute } from "@tanstack/react-router";

import { Feed } from "#/features/feed/feed.tsx";
import { load } from "#/lib/load.ts";
import { quotesQuery } from "#/lib/queries.ts";
import { Empty } from "#/ui/empty.tsx";

export const Route = createFileRoute("/_app/$handle/post/$postId/_activity/quotes")({
  loader: ({ context: { queryClient }, params: { postId } }) =>
    load(queryClient.ensureInfiniteQueryData(quotesQuery(postId))),
  component: Quotes,
});

function Quotes() {
  const { postId } = Route.useParams();
  return (
    <Feed
      name={`quotes ${postId}`}
      query={quotesQuery(postId)}
      empty={<Empty title="No quotes yet">When someone quotes this post, it shows up here.</Empty>}
    />
  );
}
