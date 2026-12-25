import { useRef } from "react";

import { useAskToDelete } from "#/features/feed/deletion.tsx";
import { PostActions } from "#/features/feed/post-actions.tsx";
import { People, PostBody } from "#/features/feed/post.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { cn } from "#/lib/cn.ts";
import { formatFull, formatTime } from "#/lib/dates.ts";
import { useSeen } from "#/lib/seen.ts";
import type { Post } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { Count } from "#/ui/count.tsx";
import { Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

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
          "mt-3 max-tablet:[--bleed-left:16px] max-tablet:[--bleed-right:16px]",
          // Several parts hang on a line under the photo, as in the feed.
          partCount > 1
            ? "pl-13 [--bleed-left:52px] [--line-start:-6px] max-tablet:[--bleed-left:68px]"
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

/** When it went out and how many saw it. When it was written stands on the right, where dates live. */
function Stamp({ post: { kind, publishedAt, dueAt, writtenAt, counts } }: { post: Post }) {
  const at = publishedAt ?? dueAt;
  return (
    <p className="mt-3 flex justify-between gap-4 text-13 text-ink-3">
      {/* The dot is cut off when the views don’t fit beside the day and start a line. */}
      <span className="-ml-3 flex flex-wrap [clip-path:inset(0_0_0_12px)] *:pl-3">
        <span>
          {kind === "post" && (publishedAt ? "Went out " : "Goes out ")}
          <Day at={at} /> at <Day at={at} format={formatTime} />
        </span>
        {counts.views > 0 && (
          <span className="relative before:absolute before:left-1 before:content-['·']">
            <Count value={counts.views} /> {counts.views === 1 ? "view" : "views"}
          </span>
        )}
      </span>
      {kind === "post" && (
        <Tooltip side="top" label={<Day at={writtenAt} format={formatFull} />}>
          <span className="shrink-0">
            Written <Day at={writtenAt} />
          </span>
        </Tooltip>
      )}
    </p>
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
