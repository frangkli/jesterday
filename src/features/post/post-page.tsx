import { useSuspenseInfiniteQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useElementScrollRestoration, useRouter } from "@tanstack/react-router";
import { type RefObject, useEffectEvent, useLayoutEffect, useRef } from "react";

import { FeedSkeleton, More, Pages } from "#/features/feed/feed.tsx";
import { PostActions } from "#/features/feed/post-actions.tsx";
import { GonePost, PostBody, PostHeader, People } from "#/features/feed/post.tsx";
import { Row } from "#/features/feed/row.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { isGone } from "#/lib/cache.ts";
import { formatTime } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { usePending, usePendingReplies } from "#/lib/posts.ts";
import { postQuery, repliesQuery } from "#/lib/queries.ts";
import { useSeen } from "#/lib/seen.ts";
import type { Gone, Post } from "#/shared/contract.ts";
import { MissingPage } from "#/shell/page-error.tsx";
import { TitleHeader } from "#/shell/page-header.tsx";
import { pageKey } from "#/state/layers.ts";
import { formatCount } from "#/ui/count.tsx";
import { Day } from "#/ui/time.tsx";

import { ReplyBox } from "./reply-box.tsx";
import { Reply, type ReplyItem } from "./reply.tsx";

export function PostPage({ id }: { id: string }) {
  const { data } = useSuspenseQuery(postQuery(id));
  // It can be deleted while someone is reading it.
  if (isGone(data.post)) return <MissingPage why="deleted" />;
  return <Conversation post={data.post} above={data.above} />;
}

function Conversation({ post: cached, above }: { post: Post; above: (Post | Gone)[] }) {
  const post = usePending(cached);
  const { person: me } = useMe();
  const top = useRef<HTMLDivElement>(null);
  useStartAt(top, above.length > 0);
  return (
    <>
      <TitleHeader title={post.kind === "reply" ? "Reply" : "Post"} back />
      {above.map((earlier) => (
        <Earlier key={earlier.id} post={earlier} />
      ))}
      {/* Its own top edge ends up right below the header, which is what the margin is for. */}
      <div ref={top} className="scroll-mt-13">
        <MainPost post={post} />
        {post.publishedAt !== null && (
          <>
            {me && <ReplyBox post={post} />}
            <section
              aria-label="Replies"
              // Room to scroll up to the post, however few replies it has.
              className={above.length > 0 ? "min-h-[calc(100dvh-240px)]" : undefined}
            >
              <Pages
                name={post.id}
                failed="The replies didn’t load"
                skeleton={<FeedSkeleton count={3} />}
              >
                <Replies post={post} />
              </Pages>
            </section>
          </>
        )}
      </div>
    </>
  );
}

/** Opening a reply shows the reply first. What it answers is above it, a scroll away. */
function useStartAt(element: RefObject<HTMLElement | null>, isBelowOthers: boolean) {
  const router = useRouter();
  const isReturning = useElementScrollRestoration({ getElement: () => window, getKey: pageKey });
  const onArrival = useEffectEvent(() => {
    // The first page someone opens is written by the server, and starts at its top like any other.
    if (!isBelowOthers || isReturning || !router.stores.resolvedLocation.get()) return;
    // The router scrolls a new page to its top first.
    const stop = router.subscribe("onRendered", () => {
      stop();
      element.current?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return stop;
  });
  useLayoutEffect(() => onArrival(), []);
}

/** A post that the one below answers. The line leads from its author's photo to the next one. */
function Earlier({ post }: { post: Post | Gone }) {
  if (isGone(post))
    return (
      <div className="max-tablet:px-4">
        <GonePost {...post} />
      </div>
    );
  return <EarlierPost post={post} />;
}

function EarlierPost({ post: cached }: { post: Post }) {
  const post = usePending(cached);
  const { author, parts } = post;
  return (
    <Row post={post} label={`${author.name}: ${parts[0]?.text ?? ""}`} className="after:hidden">
      <span className="absolute top-10 -bottom-4 left-[31px] w-0.5 bg-ring-strong max-tablet:left-[35px]" />
      <PersonAvatar person={author} size={40} className="relative self-start" />
      <div className="min-w-0 grow">
        <PostHeader post={post} />
        <PostBody post={post} />
        <PostActions post={post} className="mt-0.5" />
      </div>
    </Row>
  );
}

function MainPost({ post }: { post: Post }) {
  const { author, kind, publishedAt, dueAt, writtenAt, counts, tagged } = post;
  const { views } = counts;
  const article = useRef<HTMLElement>(null);
  useSeen(article, publishedAt ? post.id : undefined);
  return (
    <article ref={article} data-post={post.id} className="relative pt-4 max-tablet:px-4">
      <div className="flex items-center gap-3">
        <PersonAvatar person={author} size={40} />
        <div className="min-w-0 leading-tight">
          <PersonName person={author} className="block text-15" />
          <span className="block truncate text-14 text-ink-3">@{author.handle}</span>
        </div>
      </div>
      <div className="mt-3 [&_p[dir]]:text-18">
        <PostBody post={post} isWhole />
      </div>
      {tagged.length > 0 && <People words="With" people={tagged} />}
      <p className="mt-3 flex flex-wrap justify-between gap-x-4 text-13 text-ink-3">
        <span>
          {kind === "post" && (publishedAt ? "Went out " : "Goes out ")}
          <Day at={publishedAt ?? dueAt} /> at <Day at={publishedAt ?? dueAt} format={formatTime} />
          {views > 0 && ` · ${formatCount(views)} ${views === 1 ? "view" : "views"}`}
        </span>
        {kind === "post" && (
          <span>
            Written <Day at={writtenAt} />
          </span>
        )}
      </p>
      {publishedAt && <PostActions post={post} className="mt-2.5 mb-2.5" />}
    </article>
  );
}

function Replies({ post }: { post: Post }) {
  const list = useSuspenseInfiniteQuery(repliesQuery(post.id, "relevant"));
  const fetched = list.data.pages.flatMap(({ items }) => items);
  const known = new Set(fetched.map((item) => item.post.id));
  // Yours are here at once. The server's answer then takes their place.
  const sending = usePendingReplies(post).filter(({ id }) => !known.has(id));
  const items: ReplyItem[] = [
    ...sending.map((reply) => ({ post: reply, below: [], more: 0 })),
    ...fetched,
  ];

  return (
    <>
      <Rows name={`replies ${post.id}`} items={items} keyOf={(item) => item.post.id} row={Reply} />
      {items.length === 0 && (
        <p className="py-14 text-center text-14 text-ink-3">No replies yet.</p>
      )}
      <More query={list} skeleton={<FeedSkeleton count={2} />} />
    </>
  );
}
