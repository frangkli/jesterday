import { createFileRoute } from "@tanstack/react-router";

import { Feed } from "#/features/feed/feed.tsx";
import { load, title } from "#/lib/load.ts";
import { savedQuery } from "#/lib/queries.ts";
import { Empty } from "#/ui/empty.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";

export const Route = createFileRoute("/_app/_member/saved")({
  loader: ({ context: { queryClient } }) => load(queryClient.ensureInfiniteQueryData(savedQuery)),
  head: () => ({ meta: [title("Saved")] }),
  component: Saved,
});

function Saved() {
  return (
    <>
      {/* A phone has it in the menu on your profile, and not in its bar. */}
      <TitleHeader title="Saved" back="phone" />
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
