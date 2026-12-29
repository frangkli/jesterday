import type { ErrorComponentProps, NotFoundRouteProps } from "@tanstack/react-router";
import { useNavigate, useParams, useRouter } from "@tanstack/react-router";

import { FeedSkeleton } from "#/features/feed/skeleton.tsx";
import { lacksPage } from "#/lib/fetch-pages.ts";
import type { Missing } from "#/lib/load.ts";
import { whyFailed } from "#/lib/query-client.ts";
import { useBackOnline, useIsOffline } from "#/lib/use-online.ts";
import { Empty } from "#/ui/empty.tsx";
import { Offline } from "#/ui/offline.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";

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

function useWayHome() {
  const navigate = useNavigate();
  return { label: "Go to the home page", onClick: () => void navigate({ to: "/" }) };
}

export function MissingPage({ why }: { why: Missing }) {
  const action = useWayHome();
  const { title, words } = WHY[why];
  return (
    <>
      <TitleHeader title={why === "missing" ? "Not found" : "Post"} back />
      <Empty title={title} action={action}>
        {words}
      </Empty>
    </>
  );
}

/** For the address of someone who isn't here, or goes by another name now. */
export function MissingPerson() {
  const { handle } = useParams({ strict: false });
  const action = useWayHome();
  return (
    <>
      <TitleHeader title="Not found" back />
      <Empty title={`Nobody is called @${handle}`} action={action}>
        They may have left or changed their handle, or the link may have a mistake in it.
      </Empty>
    </>
  );
}

/** For an address that leads nowhere, and for what the reader may not see. */
export const NotFoundPage = ({ data }: NotFoundRouteProps) => (
  <MissingPage why={data === "deleted" || data === "blocked" ? data : "missing"} />
);

export function ErrorPage({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const isOffline = useIsOffline();
  const tryAgain = () => {
    if (lacksPage()) return location.reload();
    reset();
    void router.invalidate();
  };
  useBackOnline(tryAgain);
  return (
    <>
      <TitleHeader title={isOffline ? "Offline" : "Something went wrong"} back />
      {isOffline ? (
        <Offline />
      ) : (
        <Empty
          title="This page didn’t load"
          action={{
            label: "Try again",
            onClick: tryAgain,
          }}
        >
          {whyFailed(error)} Anything you’ve scheduled is safe and will still go out.
        </Empty>
      )}
    </>
  );
}

/** While a page is on its way and it takes long enough to notice. */
export const PendingPage = () => (
  <>
    <TitleHeader title={<span className="skeleton block h-2.5 w-24 rounded-full" />} />
    <FeedSkeleton />
  </>
);
