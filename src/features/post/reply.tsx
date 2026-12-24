import { Link } from "@tanstack/react-router";

import { ReplyActions } from "#/features/feed/post-actions.tsx";
import { PostAge, PostBody } from "#/features/feed/post.tsx";
import { postLink, Row } from "#/features/feed/row.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { plural } from "#/lib/plural.ts";
import { useIsDeleting, usePending } from "#/lib/posts.ts";
import type { Gone, Post } from "#/shared/contract.ts";
import { Glide } from "#/ui/glide.tsx";

export interface ReplyItem {
  post: Post | Gone;
  /** What continues it in place, usually the author answering. */
  below: (Post | Gone)[];
  /** How many more there are below that. */
  more: number;
}

/** A reply and what follows it, held together by a line between their photos. */
export function Reply({ item: { post, below, more } }: { item: ReplyItem }) {
  const isDeleting = useIsDeleting(post.id);
  const isShown = !isGone(post) && !isDeleting;
  return (
    // A deleted reply leaves nothing behind, so what is below closes up.
    <Glide value={{ kind: isShown ? "shown" : "gone", post }}>
      {(shown) =>
        shown.kind === "shown" &&
        !isGone(shown.post) && (
          <>
            <ReplyRow post={shown.post} isJoined={below.length > 0 || more > 0} />
            {below.map((reply, index) =>
              isGone(reply) ? null : (
                <ReplyRow
                  key={reply.id}
                  post={reply}
                  isJoined={index < below.length - 1 || more > 0}
                />
              ),
            )}
            {more > 0 && (
              <Link
                {...postLink(shown.post)}
                className="relative -mx-3 flex h-10 items-center rounded-xl pl-16 text-14 text-ink-2 after:absolute after:right-3 after:bottom-0 after:left-16 after:h-px after:bg-line hover:bg-fill hover:text-ink max-tablet:mx-0 max-tablet:h-11 max-tablet:rounded-none max-tablet:pl-17 max-tablet:after:right-4 max-tablet:after:left-17"
              >
                <Line className="top-0 h-3.5" />
                {plural(more, "more reply", "more replies")}
              </Link>
            )}
          </>
        )
      }
    </Glide>
  );
}

/** From one photo to the next, on the middle of both. */
const Line = ({ className }: { className: string }) => (
  <span
    className={cn("absolute left-[31px] w-0.5 bg-ring-strong max-tablet:left-[35px]", className)}
  />
);

function ReplyRow({ post: cached, isJoined }: { post: Post; isJoined: boolean }) {
  const post = usePending(cached);
  const { author, parts, publishedAt, writtenAt } = post;
  return (
    <Row
      post={post}
      label={`${author.name}: ${parts[0]?.text ?? ""}`}
      className={cn("pt-3.5 pb-3.5", isJoined && "after:hidden")}
    >
      {isJoined && <Line className="top-10 -bottom-3.5" />}
      <PersonAvatar person={author} size={40} className="relative self-start" />
      <div className="min-w-0 grow">
        <header className="flex items-center gap-1.5 text-15">
          <PersonName person={author} />
          <span className="min-w-0 shrink-[3] truncate text-14 text-ink-3 max-tablet:hidden">
            @{author.handle}
          </span>
          <PostAge post={post} at={publishedAt ?? writtenAt} />
          <ReplyActions post={post} className="-my-1.5 ml-auto pl-3 max-[359px]:pl-1" />
        </header>
        <PostBody post={post} />
      </div>
    </Row>
  );
}
