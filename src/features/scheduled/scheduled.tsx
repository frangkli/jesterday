import { useSuspenseQuery } from "@tanstack/react-query";

import { Quote, PostBody } from "#/features/feed/post.tsx";
import { isGone } from "#/lib/cache.ts";
import { formatDistance, formatTime, formatWeekday } from "#/lib/dates.ts";
import { scheduledQuery } from "#/lib/queries.ts";
import type { ScheduledItem } from "#/shared/contract.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { useCompose } from "#/state/compose.tsx";
import { Empty } from "#/ui/empty.tsx";
import { SmallRepostIcon } from "#/ui/icons.tsx";
import { Day } from "#/ui/time.tsx";

export function Scheduled() {
  const { data: items } = useSuspenseQuery(scheduledQuery);
  const compose = useCompose();
  return (
    <>
      <TitleHeader title="Scheduled" />
      <div className="max-tablet:px-4">
        {items.length === 0 && (
          <Empty title="Nothing scheduled" action={{ label: "New post", onClick: compose.open }}>
            Posts wait here until the day they go out. That’s a month from now, unless you choose
            another day.
          </Empty>
        )}
        {items.map((item) => (
          <ScheduledRow key={item.id} item={item} />
        ))}
      </div>
    </>
  );
}

function ScheduledRow({ item: { what, post, dueAt } }: { item: ScheduledItem }) {
  return (
    <div className="flex items-baseline gap-2 border-t border-line py-4 first:border-t-0">
      <div className="min-w-0 grow pr-8 max-tablet:pr-3">
        {what === "repost" ? (
          <>
            <p className="flex items-baseline gap-1.5 text-13 text-ink-3">
              <SmallRepostIcon className="-ml-[2.5px] shrink-0 self-center" />
              Repost
            </p>
            <Quote quote={post} />
          </>
        ) : (
          !isGone(post) && <PostBody post={post} />
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-14">
          <Day at={dueAt} format={formatWeekday} />
        </p>
        <p className="text-13 text-ink-3">
          <Day at={dueAt} format={formatTime} />
          <span className="max-tablet:hidden">
            , <Day at={dueAt} format={formatDistance} />
          </span>
        </p>
      </div>
    </div>
  );
}
