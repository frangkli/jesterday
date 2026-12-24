import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Suspense } from "react";

import { InlineComposer } from "#/features/composer/inline-composer.tsx";
import { Feed } from "#/features/feed/feed.tsx";
import { NewPosts, useRefreshFeed } from "#/features/feed/new-posts.tsx";
import { feedQuery, listsQuery } from "#/lib/queries.ts";
import { PageHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { Mark } from "#/ui/logo.tsx";
import { Tabs } from "#/ui/tabs.tsx";

const EMPTY = {
  "for-you": "When posts go out, the ones people like most show up here.",
  following: "Follow a few people and their posts will show up here as they go out.",
  list: "Posts by the people in this list will show up here as they go out.",
};

export function Home({ feed }: { feed: string }) {
  const kind = feed === "for-you" || feed === "following" ? feed : "list";
  return (
    <>
      <PageHeader>
        <h1 className="sr-only">Home</h1>
        <Mark className="mr-5 mb-px tablet:hidden" />
        <Suspense>
          <FeedTabs feed={feed} />
        </Suspense>
        <NewPosts key={feed} feed={feed} />
      </PageHeader>
      {/* A phone writes on a whole page of its own. */}
      <InlineComposer className="mt-4 mb-1 max-tablet:hidden" />
      <Feed
        name={feed}
        query={feedQuery(feed)}
        empty={<Empty title="Nothing here yet">{EMPTY[kind]}</Empty>}
        end="You’re up to date."
      />
    </>
  );
}

/** Both feeds, then the lists you pinned. */
function FeedTabs({ feed }: { feed: string }) {
  const { data: lists } = useSuspenseQuery(listsQuery);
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
