import { useRef } from "react";

import { useAskToDelete } from "#/features/feed/deletion.tsx";
import { PostActions } from "#/features/feed/post-actions.tsx";
import { People, PostBody } from "#/features/feed/post.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDistance, formatFull, formatTime, formatWait, monthsBetween } from "#/lib/dates.ts";
import { useSeen } from "#/lib/seen.ts";
import type { Post } from "#/shared/contract.ts";
import { weightedLength } from "#/shared/text.ts";
import { Button } from "#/ui/button.tsx";
import { Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";
import { WaitLine } from "#/ui/wait-line.tsx";

interface MainPostProps {
  post: Post;
  /** Beside an open photo it would be there twice. */
  hasMedia?: boolean;
}

/** The post that its page is about. */
export function MainPost({ post, hasMedia = true }: MainPostProps) {
  const { author, partCount, publishedAt, tagged } = post;
  const article = useRef<HTMLElement>(null);
  useSeen(article, publishedAt ? post.id : undefined);
  return (
    <article ref={article} data-post={post.id} className="relative pt-4 max-tablet:px-4">
      <div className="flex items-center gap-3">
        <PersonAvatar person={author} size={40} data-travels="avatar" />
        <div className="min-w-0 leading-tight">
          <PersonName
            person={author}
            className="block w-fit max-w-full text-15"
            data-travels="name"
          />
          <span className="block truncate text-14 text-ink-3">@{author.handle}</span>
        </div>
      </div>
      <div
        className={cn(
          "mt-3 max-tablet:[--bleed-left:--spacing(4)] max-tablet:[--bleed-right:--spacing(4)]",
          // Several parts hang on a line under the photo, as in the feed.
          partCount > 1
            ? "pl-13 [--bleed-left:--spacing(13)] [--line-start:--spacing(-1.5)] max-tablet:[--bleed-left:--spacing(17)]"
            : isFewWords(post)
              ? "[&_p[dir]]:text-28 max-tablet:[&_p[dir]]:text-22"
              : "[&_p[dir]]:text-18",
        )}
      >
        <PostBody post={post} isWhole hasMedia={hasMedia} />
      </div>
      {tagged.length > 0 && <People words="With" people={tagged} />}
      <Stamp post={post} />
      {publishedAt ? <PostActions post={post} className="my-2.5" /> : <Waiting post={post} />}
    </article>
  );
}

/** Few enough to be set larger, with nothing beside them. */
const isFewWords = ({ parts: [part], partCount, quote }: Post) =>
  part !== undefined &&
  partCount === 1 &&
  !(quote || part.media.length || part.poll || part.link) &&
  weightedLength(part.text) <= 100;

/** From the day it was written to the day it went out, and how long that took. */
function Stamp({ post: { kind, publishedAt, dueAt, writtenAt } }: { post: Post }) {
  const clock = useClock();
  const at = publishedAt ?? dueAt;
  const out = (
    <span>
      <Day at={at} /> at <Day at={at} format={formatTime} />
    </span>
  );
  // Replies don't wait.
  if (kind !== "post") return <p className="mt-3 text-13 text-ink-3">{out}</p>;
  const [from, to] = [new Date(writtenAt), new Date(at)];
  const over = (clock.now.getTime() - from.getTime()) / (to.getTime() - from.getTime());
  return (
    <div className="mt-4.5 text-13 text-ink-3">
      <WaitLine
        over={publishedAt ? 1 : Math.min(over, 1)}
        months={monthsBetween(from, to)}
        className="text-ink"
      >
        {publishedAt ? formatWait(from, to, clock) : formatDistance(to, clock)}
      </WaitLine>
      <p className="mt-1 flex justify-between gap-4">
        <Tooltip side="top" label={<Day at={writtenAt} format={formatFull} />}>
          <span>
            Written <Day at={writtenAt} />
          </span>
        </Tooltip>
        <span>
          {publishedAt ? "Went out" : "Goes out"} {out}
        </span>
      </p>
    </div>
  );
}

/** Nobody can like or answer it yet. The only thing left to decide is whether it goes out at all. */
function Waiting({ post }: { post: Post }) {
  const askToDelete = useAskToDelete();
  return (
    <div className="mt-4 mb-3 flex items-center justify-between gap-4 rounded-xl bg-track py-2 pr-2 pl-3.5 text-14 text-ink-2">
      Only you can see it until then.
      <Button size={32} onClick={() => askToDelete(post)}>
        Delete
      </Button>
    </div>
  );
}
