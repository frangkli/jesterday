import { useSuspenseQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { createContext, use, useEffect, useRef, useState } from "react";

import { useOpenDrafts } from "#/features/composer/open-drafts.ts";
import { useAskToDelete, useAskToUnrepost } from "#/features/feed/deletion.tsx";
import { MediaGrid } from "#/features/feed/media.tsx";
import { PostText } from "#/features/feed/post-text.tsx";
import { Row } from "#/features/feed/row.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { formatDistance, formatTime, formatWeekday } from "#/lib/dates.ts";
import { scrollBehavior, unfolding } from "#/lib/motion.ts";
import { plural } from "#/lib/plural.ts";
import { useDropRepost, useIsDeleting, useIsUnreposting } from "#/lib/posts.ts";
import { scheduledQuery } from "#/lib/queries.ts";
import type { Post, ScheduledItem } from "#/shared/contract.ts";
import { useCompose } from "#/state/compose.tsx";
import { isGoingOut, useWaiting } from "#/state/scheduled.ts";
import { Button, IconButton } from "#/ui/button.tsx";
import { Empty } from "#/ui/empty.tsx";
import { SmallRepostIcon, TrashIcon } from "#/ui/icons.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";
import { Pages } from "#/ui/pages.tsx";
import { Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { Horizon } from "./horizon.tsx";

export function Scheduled() {
  const openDrafts = useOpenDrafts();
  return (
    <>
      <TitleHeader
        title="Scheduled"
        end={
          <Button variant="quiet" size={32} onClick={openDrafts} className="-mr-3">
            Drafts
          </Button>
        }
      />
      <Pages name="scheduled" failed="Your posts didn’t load" skeleton={<Skeleton />}>
        <Waiting />
      </Pages>
    </>
  );
}

/** Until a row has closed. */
const CLOSE_MS = 400;

interface Leaving {
  id: string;
  /** What was there, while its row closes. */
  left: ScheduledItem;
}
type Shown = ScheduledItem | Leaving;
const hasLeft = (item: Shown): item is Leaving => "left" in item;

/** Keeps what went out or was deleted in its place for a moment, so its row can close. */
function useLeaving(items: ScheduledItem[]): Shown[] {
  const [last, setLast] = useState(items);
  const [shown, setShown] = useState<Shown[]>(items);
  if (last !== items) {
    setLast(items);
    const ids = new Set(items.map(({ id }) => id));
    const next: Shown[] = [...items];
    // Each one that is gone goes right behind whatever was above it.
    for (const [index, item] of shown.entries()) {
      if (ids.has(item.id)) continue;
      const above = shown[index - 1]?.id;
      const gone = hasLeft(item) ? item : { id: item.id, left: item };
      next.splice(next.findIndex(({ id }) => id === above) + 1, 0, gone);
    }
    setShown(next);
  }
  useEffect(() => {
    if (!shown.some(hasLeft)) return;
    const timer = setTimeout(
      () => setShown((now) => now.filter((item) => !hasLeft(item))),
      CLOSE_MS,
    );
    return () => clearTimeout(timer);
  }, [shown]);
  return shown;
}

/** Resting on a row lights up its mark on the line above, and resting on a mark its row. */
const Pointing = createContext<{ mark: string | null; onRow: (id: string | null) => void }>({
  mark: null,
  onRow: () => {},
});

function Waiting() {
  const { data } = useSuspenseQuery(scheduledQuery);
  const shown = useLeaving(useWaiting(data));
  const compose = useCompose();
  const [row, onRow] = useState<string | null>(null);
  const [mark, onMark] = useState<string | null>(null);
  const marks = shown.map((item) => ({
    id: item.id,
    dueAt: hasLeft(item) ? item.left.dueAt : item.dueAt,
    isLeaving: hasLeft(item) || !isGoingOut(item),
  }));
  const goTo = (id: string) =>
    document
      .querySelector(`[data-key="${id}"]`)
      ?.scrollIntoView({ block: "center", behavior: scrollBehavior() });

  if (shown.length === 0)
    return (
      <>
        <div className="max-tablet:px-4">
          <Horizon marks={[]} />
          <div className="h-px bg-line" />
        </div>
        <Empty
          title="Nothing scheduled"
          action={{ label: "New post", onClick: () => compose.open() }}
        >
          Posts wait here until the day they go out. That’s a month from now, unless you choose
          another day.
        </Empty>
      </>
    );
  return (
    <>
      <div className="max-tablet:px-4">
        <Horizon marks={marks} pointed={mark ?? row} onPoint={onMark} onChoose={goTo} />
        <div className="h-px bg-line" />
      </div>
      <Pointing value={{ mark, onRow }}>
        <Rows name="scheduled" items={shown} keyOf={({ id }) => id} row={ScheduledRow} />
      </Pointing>
    </>
  );
}

function ScheduledRow({ item }: { item: Shown }) {
  const shown = hasLeft(item) ? item.left : item;
  const isDeleting = useIsDeleting(shown.id);
  const isUnreposting = useIsUnreposting(shown.post.id);
  const isDeleted = shown.what === "post" && isGone(shown.post);
  const isGoing =
    hasLeft(item) || isDeleted || (shown.what === "repost" ? isUnreposting : isDeleting);
  const place = useRef<HTMLDivElement>(null);

  /** After a delete, the keyboard moves to the row that takes its place. */
  const onClosed = () => {
    if (pressed !== shown.id) return;
    const row = place.current?.closest("[data-key]");
    const next = row?.nextElementSibling ?? row?.previousElementSibling;
    next?.querySelector<HTMLElement>("[data-delete]")?.focus({ preventScroll: true });
  };
  return (
    <div ref={place}>
      <AnimatePresence initial={false} onExitComplete={onClosed}>
        {!isGoing && (
          <m.div {...unfolding} className="overflow-y-clip">
            <WaitingRow item={shown} />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The one whose bin was pressed last. */
let pressed = "";

const LOST = {
  deleted: "The post was deleted, so this won’t go out.",
  blocked: "You can’t see the post any more, so this won’t go out.",
  missing: "The post doesn’t exist any more, so this won’t go out.",
} as const;

/** Words on the left, the day on the right. Pressing it shows all of it, on a page only you can see. */
function WaitingRow({ item }: { item: ScheduledItem }) {
  const { id, what, post, dueAt, originalAuthor } = item;
  const { mark, onRow } = use(Pointing);
  const askToDelete = useAskToDelete();
  const askToUnrepost = useAskToUnrepost();
  const drop = useDropRepost();
  const isRepost = what === "repost";
  const isLost = isGone(post);
  const words = isLost ? LOST[post.gone] : post.parts[0]?.text;
  const remove = () => {
    pressed = id;
    if (isLost) drop(item);
    else if (isRepost) askToUnrepost(post);
    else askToDelete(post);
  };
  return (
    <div onPointerEnter={() => onRow(id)} onPointerLeave={() => onRow(null)}>
      <Row
        post={isLost ? undefined : post}
        label={[isRepost && "Repost.", words].filter(Boolean).join(" ")}
        className={cn(
          "items-baseline gap-2! py-4! transition-colors duration-150 after:left-3! max-tablet:after:left-4!",
          mark === id && "bg-fill",
        )}
      >
        <div className="min-w-0 grow pr-8 max-tablet:pr-3">
          {isRepost && (
            <p className="mb-0.5 flex items-baseline gap-1.5 text-13 text-ink-3">
              <SmallRepostIcon className="-ml-[2.5px] shrink-0 self-center" />
              {originalAuthor ? `Repost of ${originalAuthor.name}` : "Repost"}
            </p>
          )}
          {isLost ? (
            <p className="text-15 text-pretty text-ink-3">{words}</p>
          ) : (
            <Summary post={post} isQuiet={isRepost} />
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className={cn("text-14", isLost && "text-ink-3")}>
            <Day at={dueAt} format={formatWeekday} />
          </p>
          <p className="text-13 text-ink-3">
            {/* On a phone, how far away it is. The time is on the page of the post. */}
            <span className="max-tablet:hidden">
              <Day at={dueAt} format={formatTime} />,{" "}
            </span>
            <Day at={dueAt} format={formatDistance} />
          </p>
        </div>
        <Tooltip label={isLost ? "Remove" : isRepost ? "Cancel" : "Delete"}>
          <IconButton
            label={isLost ? "Remove it" : isRepost ? "Cancel this repost" : "Delete this post"}
            data-delete
            onClick={remove}
            className="-mt-1.75 -mr-2.75 self-start text-ink-3 hover:bg-liked-fill hover:text-liked"
          >
            <TrashIcon />
          </IconButton>
        </Tooltip>
      </Row>
    </div>
  );
}

/** The start of a post, and in a few words what else is in it. */
function Summary({ post, isQuiet }: { post: Post; isQuiet: boolean }) {
  const { parts, partCount, quote } = post;
  const [first] = parts;
  const poll = parts.find((part) => part.poll)?.poll;
  const media = first?.media ?? [];
  const details = [
    partCount > 1 && plural(partCount - 1, "more part"),
    poll && `Poll: ${poll.options.map(({ label }) => label).join(", ")}`,
    quote && (isGone(quote) ? "Quotes a post that is gone" : `Quotes ${quote.author.name}`),
    media.length > SHOWN && plural(media.length, "photo"),
  ].filter(Boolean);
  return (
    <>
      {first?.text && (
        <PostText className={cn("line-clamp-6", isQuiet && "text-ink-2")}>{first.text}</PostText>
      )}
      {media.length > 0 && (
        <MediaGrid
          media={media.slice(0, SHOWN)}
          post={post}
          className={cn("mt-2 mb-0.5", media.length === 1 ? "w-36" : "w-64")}
        />
      )}
      {details.length > 0 && <p className="mt-1 text-13 text-ink-3">{details.join(" · ")}</p>}
    </>
  );
}

const SHOWN = 4;

const Skeleton = () => (
  <div role="status" aria-label="Loading your posts" className="max-tablet:px-4">
    <span className="skeleton mt-12 mb-11 block h-px" />
    {[72, 88, 54].map((width) => (
      <span key={width} className="flex h-19 items-start gap-8 border-t border-line pt-6">
        <span className="flex grow">
          <span className="skeleton h-2.5 rounded-full" style={{ width: `${width}%` }} />
        </span>
        <span className="skeleton h-2.5 w-20 shrink-0 rounded-full" />
      </span>
    ))}
  </div>
);
