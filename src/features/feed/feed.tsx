import {
  type QueryKey,
  QueryErrorResetBoundary,
  type UseSuspenseInfiniteQueryOptions,
  useQueryErrorResetBoundary,
  useSuspenseInfiniteQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import { CatchBoundary, type ErrorComponentProps } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";

import type { ShownRow } from "#/lib/cache.ts";
import { isSelective } from "#/lib/queries.ts";
import { useBackOnline, useIsOffline } from "#/lib/use-online.ts";
import type { FeedPage } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { Empty } from "#/ui/empty.tsx";

import { Selective } from "./fold.tsx";
import { FeedEntry } from "./post.tsx";
import { rowFrame } from "./row.tsx";
import { Rows } from "./rows.tsx";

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

interface PagesProps {
  name: string;
  /** What to say when it fails, such as "The posts didn’t load". */
  failed: string;
  skeleton: ReactNode;
  children: ReactNode;
}

/** Around anything that waits for a query: what shows until it is there, and when it fails. */
export const Pages = ({ name, failed, skeleton, children }: PagesProps) => (
  <QueryErrorResetBoundary>
    <FailedWords value={failed}>
      <CatchBoundary getResetKey={() => name} errorComponent={Failed}>
        <Suspense fallback={skeleton}>{children}</Suspense>
      </CatchBoundary>
    </FailedWords>
  </QueryErrorResetBoundary>
);

const FailedWords = createContext("");

export const Offline = () => (
  <Empty title="You’re offline">
    This loads by itself once you’re back. Anything you’ve scheduled is safe and will still go out.
  </Empty>
);

function Failed({ reset }: ErrorComponentProps) {
  const queries = useQueryErrorResetBoundary();
  const tryAgain = () => {
    queries.reset();
    reset();
  };
  useBackOnline(tryAgain);
  const title = use(FailedWords);
  if (useIsOffline()) return <Offline />;
  return (
    <Empty title={title} action={{ label: "Try again", onClick: tryAgain }}>
      Check your connection. Anything you’ve scheduled is safe and will still go out.
    </Empty>
  );
}

/** How far before the end the next page is fetched. */
const AHEAD = 1600;

interface MoreProps {
  /** What `useSuspenseInfiniteQuery` gave. */
  query: {
    data: { pages: unknown[] };
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
  };
  skeleton: ReactNode;
  /** Shown once there is no more. */
  children?: ReactNode;
}

/** The end of a list, which fetches more as it comes near the screen. */
export function More({ query, skeleton, children }: MoreProps) {
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  if (!hasNextPage) return children;
  if (isFetchNextPageError)
    return (
      <div className="flex flex-col items-center gap-3 py-10">
        <p className="text-14 text-ink-2">The rest didn’t load.</p>
        <Button size={32} onClick={() => void fetchNextPage()}>
          Try again
        </Button>
      </div>
    );
  return (
    <>
      {/* A new one after every page, so a short page that doesn't fill the screen asks again. */}
      <Marker
        key={`${data.pages.length} ${isFetchingNextPage}`}
        onReach={() => void fetchNextPage({ cancelRefetch: false })}
      />
      {skeleton}
    </>
  );
}

function Marker({ onReach }: { onReach: () => void }) {
  const marker = useRef<HTMLDivElement>(null);
  const reach = useEffectEvent(onReach);
  useEffect(() => {
    if (!marker.current) return;
    // Several changes can come at once, and only the last one still holds.
    const observer = new IntersectionObserver(
      (entries) => entries.at(-1)?.isIntersecting && reach(),
      { rootMargin: `${AHEAD}px 0px` },
    );
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={marker} />;
}

const WIDTHS = ["84%", "62%", "91%", "48%", "73%"];

/** A line of text that is still to come, in the room of a real one. */
export const TextLine = ({ width }: { width: string }) => (
  <span className="flex h-5.5 items-center">
    <span className="skeleton h-2.5 rounded-full" style={{ width }} />
  </span>
);

interface FeedSkeletonProps {
  count?: number;
  /** Not for replies, which are mostly words. */
  hasPhotos?: boolean;
}

/** Stands in for posts while they load, at the size of short ones, so nothing jumps when they come. */
export function FeedSkeleton({ count = 5, hasPhotos = true }: FeedSkeletonProps) {
  return (
    <div role="status" aria-label="Loading posts">
      {Array.from({ length: count }, (_, index) => (
        <div
          // oxlint-disable-next-line react/no-array-index-key -- identical placeholders
          key={index}
          className={rowFrame}
          style={{ opacity: 1 - index * 0.16 }}
        >
          <span className="skeleton size-10 rounded-full" />
          <span className="grow">
            <TextLine width="136px" />
            <TextLine width={WIDTHS[index % WIDTHS.length] ?? ""} />
            {hasPhotos && index % WIDTHS.length === 1 && (
              <span className="skeleton mt-2.5 mb-1.5 block h-60 rounded-xl" />
            )}
            {/* The buttons are the same under every post, so they only need their room. */}
            <span className="mt-0.5 block h-8 max-tablet:h-9" />
          </span>
        </div>
      ))}
    </div>
  );
}
