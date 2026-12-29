import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { More, Pages } from "#/features/feed/feed.tsx";
import { goToTop, NewButton } from "#/features/feed/new-posts.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { TextLine, rowFrame } from "#/features/feed/skeleton.tsx";
import { api, orpc } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { refreshMe, useMe } from "#/lib/me.ts";
import { notificationsQuery, startAgain } from "#/lib/queries.ts";
import { explain } from "#/lib/query-client.ts";
import { toast } from "#/lib/toast.ts";
import type { Notification } from "#/shared/contract.ts";
import { Empty } from "#/ui/empty.tsx";
import { PageHeader } from "#/ui/page-header.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { NoticeRow } from "./notice.tsx";

type Tab = "all" | "mentions";

export function Notifications({ tab }: { tab: Tab }) {
  return (
    <>
      <PageHeader>
        <h1 className="sr-only">Notifications</h1>
        <Tabs
          value={tab}
          tabs={[
            {
              value: "all",
              label: "Notifications",
              link: <Link to="/notifications" search={{ tab: undefined }} replace />,
            },
            {
              value: "mentions",
              label: "Mentions",
              link: <Link to="/notifications" search={{ tab: "mentions" }} replace />,
            },
          ]}
        />
        <NewNotices key={tab} tab={tab} />
      </PageHeader>
      <Pages
        key={tab}
        name={tab}
        failed="Your notifications didn’t load"
        skeleton={<NoticesSkeleton />}
      >
        <Notices tab={tab} />
      </Pages>
    </>
  );
}

/**
 * Whoever has the page in front of them knows, so the number goes from the bell and the tab. Not
 * before the list is there: the server marks in it what is new since the last time.
 */
function useMarkSeen(isThere: boolean) {
  const client = useQueryClient();
  const { unread } = useMe();
  const mark = useEffectEvent(() => {
    if (document.hidden) return;
    void api.notifications.seen().then(
      () => refreshMe(client),
      () => {},
    );
  });
  useEffect(() => {
    if (unread === 0 || !isThere) return;
    mark();
    const onReturn = () => mark();
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [unread, isThere]);
}

/** New ones never push what someone is reading. They wait behind a button, as in a feed. */
function NewNotices({ tab }: { tab: Tab }) {
  const client = useQueryClient();
  const query = notificationsQuery(tab);
  const { data: asOf = "" } = useInfiniteQuery({
    ...query,
    enabled: false,
    select: ({ pages: [first] }) => first?.asOf,
  });
  const { data } = useQuery({
    ...orpc.notifications.fresh.queryOptions({ input: { tab, since: asOf } }),
    enabled: asOf !== "",
    initialData: { count: 0, people: [] },
    initialDataUpdatedAt: asOf ? Date.parse(asOf) : 0,
  });
  const show = async () => {
    try {
      const first = await api.notifications.list({ tab });
      // The server counts them as seen by now, because this page has been open.
      for (const item of first.items) item.unread ||= item.at > asOf;
      goToTop();
      await startAgain(client, query, first);
    } catch (error) {
      toast(explain(error, "Your notifications didn’t load."), undefined, "note");
    }
  };
  return <NewButton count={data.count} people={data.people} onPress={() => void show()} />;
}

function Notices({ tab }: { tab: Tab }) {
  const list = useSuspenseInfiniteQuery(notificationsQuery(tab));
  useMarkSeen(!list.isRefetching);
  const notices: Notification[] = list.data.pages.flatMap(({ items }) => items);
  if (notices.length === 0)
    return (
      <Empty title="Nothing yet">
        {tab === "all"
          ? "When someone likes, reposts or answers something of yours, you’ll hear it here. And when a post of yours goes out."
          : "When someone mentions or answers you, you’ll find it here."}
      </Empty>
    );
  return (
    <>
      <Rows
        name={`notifications ${tab}`}
        items={notices}
        keyOf={({ key }) => key}
        row={NoticeRow}
      />
      <More query={list} skeleton={<NoticesSkeleton count={2} />} />
    </>
  );
}

/** Who and what, in two lines, which most of them are. */
const NoticesSkeleton = ({ count = 8 }: { count?: number }) => (
  <div role="status" aria-label="Loading notifications">
    {Array.from({ length: count }, (_, index) => (
      <div
        // oxlint-disable-next-line react/no-array-index-key -- identical placeholders
        key={index}
        className={cn(rowFrame, "pt-3.5 pb-3.5")}
        style={{ opacity: 1 - index * 0.11 }}
      >
        <span className="skeleton size-10 rounded-full" />
        <span className="grow">
          <TextLine width="44%" />
          <TextLine width={index % 2 === 0 ? "68%" : "56%"} />
        </span>
      </div>
    ))}
  </div>
);
