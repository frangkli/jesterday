import { createFileRoute } from "@tanstack/react-router";

import { Feed } from "#/features/feed/feed.tsx";
import { load, title } from "#/lib/load.ts";
import { savedQuery } from "#/lib/queries.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";

export const Route = createFileRoute("/_app/_member/saved")({
  loader: ({ context: { queryClient } }) => load(queryClient.ensureInfiniteQueryData(savedQuery)),
  head: () => ({ meta: [title("Saved")] }),
  component: Saved,
});

function Saved() {
  return (
    <>
      <TitleHeader title="Saved" />
      <Feed
        name="saved"
        query={savedQuery}
        empty={
          <Empty title="Nothing saved">Save a post and it stays here. Only you can see this.</Empty>
        }
      />
    </>
  );
}
