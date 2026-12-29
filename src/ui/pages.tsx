import { QueryErrorResetBoundary, useQueryErrorResetBoundary } from "@tanstack/react-query";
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

import { whyFailed } from "#/lib/query-client.ts";
import { useBackOnline, useIsOffline } from "#/lib/use-online.ts";

import { Button } from "./button.tsx";
import { Empty } from "./empty.tsx";
import { Offline } from "./offline.tsx";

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

function Failed({ error, reset }: ErrorComponentProps) {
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
      {whyFailed(error)} Anything you’ve scheduled is safe and will still go out.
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
  if (isFetchNextPageError) return <RestFailed onRetry={() => void fetchNextPage()} />;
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

function RestFailed({ onRetry }: { onRetry: () => void }) {
  useBackOnline(onRetry);
  return (
    <div className="flex flex-col items-center gap-3 py-10">
      <p className="text-14 text-ink-2">The rest didn’t load.</p>
      <Button size={32} onClick={onRetry}>
        Try again
      </Button>
    </div>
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
