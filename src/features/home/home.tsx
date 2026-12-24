import { Link } from "@tanstack/react-router";
import { Suspense, useState } from "react";

import { InlineComposer } from "#/features/composer/inline-composer.tsx";
import { Feed } from "#/features/feed/feed.tsx";
import { NewPostsButton, NewPostsRow, useRefreshFeed } from "#/features/feed/new-posts.tsx";
import { useLists } from "#/lib/lists.ts";
import { useMe } from "#/lib/me.ts";
import { feedQuery } from "#/lib/queries.ts";
import { PageHeader } from "#/shell/page-header.tsx";
import { Mark } from "#/ui/logo.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { NobodyYet, NothingYet } from "./nothing-yet.tsx";

export function Home({ feed }: { feed: string }) {
  // Whether the row that new posts wait in is out of sight.
  const [isAway, setAway] = useState(false);
  const { person } = useMe();
  return (
    <>
      <PageHeader>
        <h1 className="sr-only">Home</h1>
        <Mark className="mr-5 mb-px tablet:hidden" />
        <Suspense>
          <FeedTabs feed={feed} />
        </Suspense>
        <NewPostsButton key={feed} feed={feed} isAway={isAway} />
      </PageHeader>
      {/* A phone writes on a whole page of its own. */}
      <InlineComposer className="mt-4 mb-1 max-tablet:hidden" />
      <NewPostsRow key={feed} feed={feed} onAway={setAway} />
      <Feed
        name={feed}
        query={feedQuery(feed)}
        empty={<NothingYet feed={feed} />}
        // With nobody to follow, the only posts here are your own.
        end={feed === "following" && person?.following === 0 ? <NobodyYet /> : "You’re up to date."}
      />
    </>
  );
}

/** Both feeds, then the lists you pinned. */
function FeedTabs({ feed }: { feed: string }) {
  const lists = useLists();
  const refresh = useRefreshFeed();
  const pinned = lists.filter(({ mine }) => mine.pinned);
  const tab = (value: string, label: string) => ({
    value,
    label,
    link: (
      <Link
        to="/"
        search={{ feed: value === "for-you" ? undefined : value }}
        // Going back leaves the page, instead of going through its tabs.
        replace
        onClick={() => value === feed && void refresh(feed)}
      />
    ),
  });
  return (
    <Tabs
      value={feed}
      tabs={[
        tab("for-you", "For you"),
        tab("following", "Following"),
        ...pinned.map(({ id, name }) => tab(`list:${id}`, name)),
      ]}
      // Room for a few lists. When they don't fit, the last one fades out at the edge.
      className="[scrollbar-width:none] overflow-x-auto overflow-y-hidden mask-r-from-[calc(100%-24px)] pr-6"
    />
  );
}
