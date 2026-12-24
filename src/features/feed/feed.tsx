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
import type { FeedPage } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { Empty } from "#/ui/empty.tsx";

import { FeedEntry } from "./post.tsx";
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
  /** Said below the last post. */
  end?: string;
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
  const { data, ...more } = useSuspenseInfiniteQuery(query);
  const rows: ShownRow[] = data.pages.flatMap((page) => page.rows);
  if (rows.length === 0) return empty;
  return (
    <>
      <Rows name={name} items={rows} keyOf={({ key }) => key} row={FeedEntry} />
      <More {...more} skeleton={<FeedSkeleton count={2} />}>
        {end && <p className="py-10 text-center text-14 text-ink-3">{end}</p>}
      </More>
    </>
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

function Failed({ reset }: ErrorComponentProps) {
  const queries = useQueryErrorResetBoundary();
  const tryAgain = () => {
    queries.reset();
    reset();
  };
  return (
    <Empty title={use(FailedWords)} action={{ label: "Try again", onClick: tryAgain }}>
      Check your connection. Anything you’ve scheduled is safe and will still go out.
    </Empty>
  );
}

/** How far before the end the next page is fetched. */
const AHEAD = 1600;

interface MoreProps {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => Promise<unknown>;
  skeleton: ReactNode;
  /** Shown once there is no more. */
  children?: ReactNode;
}

/** The end of a list, which fetches more as it comes near the screen. */
export function More({
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  fetchNextPage,
  skeleton,
  children,
}: MoreProps) {
  const marker = useRef<HTMLDivElement>(null);
  const isWaiting = hasNextPage && !isFetchingNextPage && !isFetchNextPageError;
  const onReach = useEffectEvent(() => void fetchNextPage());
  useEffect(() => {
    if (!isWaiting || !marker.current) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && onReach(), {
      rootMargin: `${AHEAD}px 0px`,
    });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [isWaiting]);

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
  return <div ref={marker}>{skeleton}</div>;
}

const WIDTHS = ["84%", "62%", "91%", "48%", "73%"];

/** Stands in for posts while they load, at the same size, so nothing jumps when they come. */
export function FeedSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading posts">
      {Array.from({ length: count }, (_, index) => (
        <div
          // oxlint-disable-next-line react/no-array-index-key -- identical placeholders
          key={index}
          className="flex gap-3 pt-4 pb-6 max-tablet:px-4"
          style={{ opacity: 1 - index * 0.16 }}
        >
          <span className="skeleton size-10 rounded-full" />
          <span className="flex grow flex-col gap-2.5 pt-1.5">
            <span className="skeleton h-2.5 w-34 rounded-full" />
            <span
              className="skeleton h-2.5 rounded-full"
              style={{ width: WIDTHS[index % WIDTHS.length] }}
            />
            {index % 2 === 1 && <span className="skeleton mt-1 h-60 rounded-xl" />}
          </span>
        </div>
      ))}
    </div>
  );
}
