import { useSuspenseQuery } from "@tanstack/react-query";
import { ScriptOnce, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { MissingPage } from "#/features/errors/page-error.tsx";
import { PostActions } from "#/features/feed/post-actions.tsx";
import { GonePost, PostBody, PostHeader } from "#/features/feed/post.tsx";
import { Row } from "#/features/feed/row.tsx";
import { PersonAvatar } from "#/features/people/person-link.tsx";
import { isGone } from "#/lib/cache.ts";
import { usePending } from "#/lib/posts.ts";
import { postQuery, type ReplySort } from "#/lib/queries.ts";
import type { Gone, Post } from "#/shared/contract.ts";
import { useReplyDraft } from "#/state/reply-drafts.ts";
import { START_HERE, STARTS_HERE } from "#/state/start.ts";
import { TitleHeader } from "#/ui/page-header.tsx";

import { Answers } from "./answers.tsx";
import { MainPost } from "./main-post.tsx";
import { ConversationLine, GoneRow } from "./reply-place.tsx";
import { UnsentReply } from "./unsent-reply.tsx";

export function PostPage({ id, sort }: { id: string; sort: ReplySort }) {
  const { data } = useSuspenseQuery(postQuery(id));
  const isWriting = useReplyDraft(id).text !== "";
  // It can be deleted while someone is reading it, or answering it.
  if (isGone(data.post))
    return isWriting ? <GoneWithReply post={data.post} /> : <MissingPage why={data.post.gone} />;
  return <Conversation post={data.post} above={data.above} sort={sort} />;
}

const GoneWithReply = ({ post }: { post: Gone }) => (
  <>
    <TitleHeader title="Post" back />
    <div className="mt-1.5 max-tablet:px-4">
      <GonePost {...post} />
    </div>
    <UnsentReply postId={post.id} />
  </>
);

interface ConversationProps {
  post: Post;
  above: (Post | Gone)[];
  sort: ReplySort;
}

function Conversation({ post: cached, above, sort }: ConversationProps) {
  const post = usePending(cached);
  const navigate = useNavigate();
  const isReply = above.length > 0;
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
      {/* Opening a reply shows the reply first. What it answers is above it, a scroll away. */}
      <div
        {...(isReply && STARTS_HERE)}
        // Below the header, and with room to scroll up that far, however few replies it has.
        className={isReply ? "min-h-[calc(100dvh---spacing(13))] scroll-mt-13" : undefined}
      >
        {isReply && <ScriptOnce>{START_HERE}</ScriptOnce>}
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
export const PostBesidePhoto = ({ post }: { post: Post | Gone }) =>
  isGone(post) ? (
    <>
      <GonePost {...post} />
      <UnsentReply postId={post.id} />
    </>
  ) : (
    <BesidePhoto post={post} />
  );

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
