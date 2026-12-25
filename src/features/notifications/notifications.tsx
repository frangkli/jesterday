import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";

import { More, Pages } from "#/features/feed/feed.tsx";
import { goToTop, NewButton } from "#/features/feed/new-posts.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { TextLine, rowFrame } from "#/features/feed/skeleton.tsx";
import { api, orpc } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { refreshMe, useMe } from "#/lib/me.ts";
import { notificationsQuery } from "#/lib/queries.ts";
import { useIsAtTop } from "#/lib/use-is-at-top.ts";
import type { Notification } from "#/shared/contract.ts";
import { PageHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { Gliding } from "#/ui/gliding.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { NoticeRow } from "./notice.tsx";

type Tab = "all" | "mentions";

export function Notifications({ tab }: { tab: Tab }) {
  useMarkSeen();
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

/** Whoever has the page in front of them knows, so the number goes from the bell and the tab. */
function useMarkSeen() {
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
    if (unread === 0) return;
    mark();
    const onReturn = () => mark();
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [unread]);
}

/** At the top, new ones just come in. Further down they wait behind a button, as in a feed. */
function NewNotices({ tab }: { tab: Tab }) {
  const client = useQueryClient();
  const query = notificationsQuery(tab);
  const { data: asOf } = useInfiniteQuery({
    ...query,
    enabled: false,
    select: ({ pages: [first] }) => first?.asOf,
  });
  const { data } = useQuery({
    ...orpc.notifications.fresh.queryOptions({ input: { tab, since: asOf ?? "" } }),
    enabled: asOf !== undefined,
    initialData: { count: 0, people: [] },
    initialDataUpdatedAt: asOf ? Date.parse(asOf) : 0,
  });
  const show = useEffectEvent(async () => {
    // When it fails they stay counted, and the next one that comes tries again.
    const first = await api.notifications.list({ tab }).catch(() => null);
    if (!first) return;
    client.setQueryData<InfiniteData<typeof first, string | undefined>>(query.queryKey, {
      pages: [first],
      pageParams: [undefined],
    });
  });
  const isAtTop = useIsAtTop();
  const comesIn = isAtTop && data.count > 0;
  useEffect(() => {
    if (comesIn && asOf) void show();
  }, [comesIn, asOf]);
  return (
    <NewButton
      count={isAtTop ? 0 : data.count}
      people={data.people}
      // Being at the top is what brings them in.
      onPress={goToTop}
    />
  );
}

function Notices({ tab }: { tab: Tab }) {
  const list = useSuspenseInfiniteQuery(notificationsQuery(tab));
  const box = useRef<Element>(null);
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
      {/* One more like moves its row to the top, where new ones open as well. */}
      <Gliding box={box}>
        <div
          ref={(element) => {
            box.current = element?.firstElementChild ?? null;
          }}
        >
          <Rows
            name={`notifications ${tab}`}
            items={notices}
            keyOf={({ key }) => key}
            row={NoticeRow}
          />
        </div>
      </Gliding>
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
