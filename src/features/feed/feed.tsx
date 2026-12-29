import {
  type InfiniteData,
  type QueryKey,
  useSuspenseInfiniteQuery,
  type UseSuspenseInfiniteQueryOptions,
} from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { ShownRow } from "#/lib/cache.ts";
import { isSelective } from "#/lib/queries.ts";
import type { FeedPage } from "#/shared/contract.ts";
import { More, Pages } from "#/ui/pages.tsx";

import { Selective } from "./fold.tsx";
import { FeedEntry } from "./post.tsx";
import { Rows } from "./rows.tsx";
import { FeedSkeleton } from "./skeleton.tsx";

/** What a list that comes in pages is asked for. Any of them in queries.ts fits. */
type FeedQuery = UseSuspenseInfiniteQueryOptions<
  FeedPage,
  Error,
  InfiniteData<FeedPage, string | undefined>,
  QueryKey,
  string | undefined
>;

interface FeedProps {
  /** Names the list, for remembering how tall its rows are. */
  name: string;
  query: FeedQuery;
  /** Shown when there is nothing in it. */
  empty: ReactNode;
  /** Said below the last post, or what goes there instead of words. */
  end?: ReactNode;
}

/** A list of posts with everything around it: loading, more as you go down, nothing, and failure. */
export const Feed = (props: FeedProps) => (
  <Pages
    key={props.name}
    name={props.name}
    failed="The posts didn’t load"
    skeleton={<FeedSkeleton />}
  >
    <Posts {...props} />
  </Pages>
);

function Posts({ name, query, empty, end }: FeedProps) {
  const posts = useSuspenseInfiniteQuery(query);
  const rows: ShownRow[] = posts.data.pages.flatMap((page) => page.rows);
  if (rows.length === 0) return empty;
  return (
    <Selective value={isSelective(query.queryKey)}>
      <Rows name={name} items={rows} keyOf={({ key }) => key} row={FeedEntry} />
      <More query={posts} skeleton={<FeedSkeleton count={2} />}>
        {typeof end === "string" ? (
          <p className="py-10 text-center text-14 text-ink-3">{end}</p>
        ) : (
          end
        )}
      </More>
    </Selective>
  );
}
