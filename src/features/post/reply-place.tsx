import { createContext, type ReactNode, use, useEffectEvent, useLayoutEffect, useRef } from "react";

import { FoldLine, useFold } from "#/features/feed/fold.tsx";
import { ReplyActions } from "#/features/feed/post-actions.tsx";
import { GONE, People, PostAge, PostBody } from "#/features/feed/post.tsx";
import { Row } from "#/features/feed/row.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { useIsClosing } from "#/lib/people.ts";
import { useHidReply, useIsDeleting, usePending } from "#/lib/posts.ts";
import type { Gone, Post } from "#/shared/contract.ts";
import { Glide, glide } from "#/ui/glide.tsx";

import { isDeleted, type ChainLink } from "./chain.ts";

/** Whether this is the list of replies that were hidden. */
export const AreHidden = createContext(false);

/** A reply is among the hidden ones or among the others. This one was here until you changed that. */
export function useHasLeft(post: Post | Gone) {
  const hid = useHidReply(post);
  return hid !== undefined && hid !== use(AreHidden);
}

const JUST_NOW_MS = 1_000;

/** What was written just now opens. What someone comes back to is simply there. */
export function MakesRoom({ post, children }: { post: Post | Gone; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const writtenAt = isGone(post) ? 0 : Date.parse(post.writtenAt);
  const open = useEffectEvent(() => {
    if (box.current && Date.now() - writtenAt < JUST_NOW_MS) void glide(box.current, 0);
  });
  useLayoutEffect(() => open(), []);
  return <div ref={box}>{children}</div>;
}

/**
 * Where a reply is, or was. A deleted one keeps its place while there are answers under it, so that
 * those make sense. Otherwise it closes, and one that was put away here leaves a line for a moment.
 */
export function ReplyPlace({ post, hasAnswers, goesOn, isApart }: Omit<ChainLink, "unseen">) {
  const isJoined = hasAnswers || goesOn;
  const isLeaving = useIsDeleting(post.id);
  const isClosing = useIsClosing(isGone(post) ? "" : post.author.id, true);
  const hasLeft = useHasLeft(post);
  const fold = useFold(post.id);
  let kind = "shown";
  if (isLeaving || isDeleted(post)) kind = hasAnswers ? "deleted" : "nothing";
  else if (isGone(post) || isClosing || hasLeft) kind = fold ? "folded" : "nothing";
  return (
    <Glide value={{ kind, post, fold }}>
      {(shown) => (
        <>
          {shown.kind === "shown" && !isGone(shown.post) && (
            <ReplyRow post={shown.post} isJoined={isJoined} isApart={isApart} />
          )}
          {shown.kind === "deleted" && <GoneRow gone="deleted" isJoined={isJoined} />}
          {shown.kind === "folded" && shown.fold && <FoldLine postId={post.id} fold={shown.fold} />}
        </>
      )}
    </Glide>
  );
}

/** From one photo to the next, on the middle of both. */
export const ConversationLine = ({ className }: { className: string }) => (
  <span className={cn("absolute left-7.75 w-0.5 bg-ring-strong max-tablet:left-8.75", className)} />
);

interface ReplyRowProps {
  post: Post;
  isJoined: boolean;
  isApart: boolean;
}

function ReplyRow({ post: cached, isJoined, isApart }: ReplyRowProps) {
  const post = usePending(cached);
  const { author, parts, publishedAt, writtenAt, replyTo } = post;
  return (
    <Row
      post={post}
      label={`${author.name}: ${parts[0]?.text ?? ""}`}
      className={cn("pb-3.5", isJoined && "after:hidden")}
    >
      {/* Up to the next photo, or a little way towards the answers that aren't shown. */}
      {isJoined && <ConversationLine className="top-10 -bottom-4" />}
      <PersonAvatar
        person={author}
        size={40}
        className="relative self-start"
        data-travels="avatar"
      />
      <div className="min-w-0 grow">
        <header className="flex items-center gap-1.5 text-15">
          <PersonName person={author} data-travels="name" />
          <span className="min-w-0 shrink-[3] truncate text-14 text-ink-3 in-data-narrow:hidden max-tablet:hidden">
            @{author.handle}
          </span>
          <PostAge post={post} at={publishedAt ?? writtenAt} />
          <ReplyActions post={post} className="-my-1.5 ml-auto pl-3 max-narrow:pl-1" />
        </header>
        {isApart && replyTo?.author && <People words="Reply to" people={[replyTo.author]} />}
        <PostBody post={post} />
      </div>
    </Row>
  );
}

/** Keeps the place of something in a conversation that isn't there any more. */
export const GoneRow = ({ gone, isJoined }: Pick<Gone, "gone"> & { isJoined: boolean }) => (
  <div className="relative -mx-3 flex items-center gap-3 px-3 py-3.5 text-14 text-ink-3 max-tablet:mx-0 max-tablet:px-4">
    {isJoined && <ConversationLine className="top-1/2 -bottom-4" />}
    <span className="flex w-10 shrink-0 justify-center">
      <span className="relative size-6 rounded-full bg-share" />
    </span>
    {GONE[gone]}
  </div>
);
