import type { ErrorComponentProps, NotFoundRouteProps } from "@tanstack/react-router";
import { useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";

import { FeedSkeleton } from "#/features/feed/feed.tsx";
import type { Missing } from "#/lib/load.ts";
import { Empty } from "#/ui/empty.tsx";

import { TitleHeader } from "./page-header.tsx";

const WHY = {
  missing: {
    title: "This page doesn’t exist",
    words: "It may have been deleted, or the link may have a mistake in it.",
  },
  deleted: {
    title: "This post was deleted",
    words: "All that’s left is a note in the feed, on the day it was due.",
  },
  blocked: {
    title: "You can’t see this post",
    words: "You blocked its author, or they blocked you.",
  },
} as const satisfies Record<Missing, { title: string; words: string }>;

export function MissingPage({ why }: { why: Missing }) {
  const navigate = useNavigate();
  const { title, words } = WHY[why];
  return (
    <>
      <TitleHeader title={why === "missing" ? "Not found" : "Post"} back />
      <Empty
        title={title}
        action={{ label: "Go to the home page", onClick: () => void navigate({ to: "/" }) }}
      >
        {words}
      </Empty>
    </>
  );
}

/** For the address of someone who isn't here, or goes by another name now. */
export function MissingPerson() {
  const { handle } = useParams({ strict: false });
  return (
    <>
      <TitleHeader title="Not found" back />
      <Empty title={`Nobody is called @${handle}`}>
        They may have left or changed their handle, or the link may have a mistake in it.
      </Empty>
    </>
  );
}

/** For an address that leads nowhere, and for what the reader may not see. */
export const NotFoundPage = ({ data }: NotFoundRouteProps) => (
  <MissingPage why={data === "deleted" || data === "blocked" ? data : "missing"} />
);

export function ErrorPage({ reset }: ErrorComponentProps) {
  const router = useRouter();
  const isOffline = useIsOffline();
  const tryAgain = () => {
    reset();
    void router.invalidate();
  };
  const goOn = useEffectEvent(tryAgain);
  const wasOffline = useRef(false);
  useEffect(() => {
    if (wasOffline.current && !isOffline) goOn();
    wasOffline.current = isOffline;
  }, [isOffline]);
  return (
    <>
      <TitleHeader title={isOffline ? "Offline" : "Something went wrong"} back />
      {isOffline ? (
        <Empty title="You’re offline">
          This page loads by itself once you’re back. Anything you’ve scheduled is safe and will
          still go out.
        </Empty>
      ) : (
        <Empty
          title="This page didn’t load"
          action={{
            label: "Try again",
            onClick: tryAgain,
          }}
        >
          It’s probably on our side. Anything you’ve scheduled is safe and will still go out.
        </Empty>
      )}
    </>
  );
}

const watchConnection = (onChange: () => void) => {
  addEventListener("online", onChange);
  addEventListener("offline", onChange);
  return () => {
    removeEventListener("online", onChange);
    removeEventListener("offline", onChange);
  };
};
const useIsOffline = () =>
  useSyncExternalStore(
    watchConnection,
    () => !navigator.onLine,
    () => false,
  );

/** While a page is on its way and it takes long enough to notice. */
export const PendingPage = () => (
  <>
    <TitleHeader title={<span className="skeleton block h-2.5 w-24 rounded-full" />} />
    <FeedSkeleton />
  </>
);
