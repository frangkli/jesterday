import { useSuspenseQuery } from "@tanstack/react-query";
import { useElementScrollRestoration, useNavigate, useRouter } from "@tanstack/react-router";
import { type RefObject, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import { PostActions } from "#/features/feed/post-actions.tsx";
import { PostBody, PostHeader } from "#/features/feed/post.tsx";
import { Row } from "#/features/feed/row.tsx";
import { PersonAvatar } from "#/features/people/person-link.tsx";
import { isGone } from "#/lib/cache.ts";
import { usePending } from "#/lib/posts.ts";
import { postQuery, type ReplySort } from "#/lib/queries.ts";
import type { Gone, PlainPost, Post } from "#/shared/contract.ts";
import { MissingPage } from "#/shell/page-error.tsx";
import { TitleHeader } from "#/shell/page-header.tsx";
import { pageKey } from "#/state/layers.ts";

import { Answers } from "./answers.tsx";
import { MainPost } from "./main-post.tsx";
import { ConversationLine, GoneRow } from "./reply.tsx";

export function PostPage({ id, sort }: { id: string; sort: ReplySort }) {
  const { data } = useSuspenseQuery(postQuery(id));
  // It can be deleted while someone is reading it.
  if (isGone(data.post)) return <MissingPage why={data.post.gone} />;
  return <Conversation post={data.post} above={data.above} sort={sort} />;
}

interface ConversationProps {
  post: Post;
  above: (Post | Gone)[];
  sort: ReplySort;
}

function Conversation({ post: cached, above, sort }: ConversationProps) {
  const post = usePending(cached);
  const navigate = useNavigate();
  const top = useRef<HTMLDivElement>(null);
  const isReply = above.length > 0;
  useStartAt(top, isReply);
  return (
    <>
      <TitleHeader title={post.kind === "reply" ? "Reply" : "Post"} back />
      {above.map((earlier) =>
        isGone(earlier) ? (
          <GoneRow key={earlier.id} gone={earlier.gone} isJoined />
        ) : (
          <EarlierPost key={earlier.id} post={earlier} />
        ),
      )}
      {/* Its own top edge ends up right below the header, which is what the margin is for. */}
      <div
        ref={top}
        // Room to scroll up to the post, however few replies it has.
        className={isReply ? "start-here min-h-[calc(100dvh-52px)] scroll-mt-13" : undefined}
      >
        <MainPost post={post} />
        {post.publishedAt !== null && (
          <Answers
            post={post}
            sort={sort}
            onSort={(next) =>
              void navigate({
                to: ".",
                search: { replies: next === "relevant" ? undefined : next },
                replace: true,
                resetScroll: false,
              })
            }
          />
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
    // The first page someone opens is written by the server. There, `start-here` in styles.css does it.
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
function EarlierPost({ post: cached }: { post: Post }) {
  const post = usePending(cached);
  const { author, parts } = post;
  return (
    <Row post={post} label={`${author.name}: ${parts[0]?.text ?? ""}`} className="after:hidden">
      <ConversationLine className="top-10 -bottom-4" />
      <PersonAvatar person={author} size={40} className="relative self-start" />
      <div className="min-w-0 grow">
        <PostHeader post={post} />
        <PostBody post={post} />
        <PostActions post={post} className="mt-0.5" />
      </div>
    </Row>
  );
}

/** The post and its replies, for beside an open photo. */
export function PostBesidePhoto({ post: opened }: { post: PlainPost }) {
  const { data } = useSuspenseQuery(postQuery(opened.id));
  if (isGone(data.post)) return null;
  return <BesidePhoto post={data.post} />;
}

function BesidePhoto({ post: cached }: { post: Post }) {
  const post = usePending(cached);
  const [sort, setSort] = useState<ReplySort>("relevant");
  return (
    <>
      <MainPost post={post} hasMedia={false} />
      {post.publishedAt !== null && <Answers post={post} sort={sort} onSort={setSort} />}
    </>
  );
}
