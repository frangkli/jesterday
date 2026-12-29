import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Suspense } from "react";

import { Selective } from "#/features/feed/fold.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { FeedSkeleton } from "#/features/feed/skeleton.tsx";
import { isGone } from "#/lib/cache.ts";
import { useSignInFirst } from "#/lib/changes.ts";
import { useMe } from "#/lib/me.ts";
import { type ReplySort, repliesQuery } from "#/lib/queries.ts";
import { useSentReplies } from "#/lib/replies.ts";
import type { Post } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { Count } from "#/ui/count.tsx";
import { Glide } from "#/ui/glide.tsx";
import { ChevronDownIcon } from "#/ui/icons.tsx";
import { Menu, MenuChoice } from "#/ui/menu.tsx";
import { More, Pages } from "#/ui/pages.tsx";

import { type ReplyItem, SentReplies } from "./chain.ts";
import { ReplyBox } from "./reply-box-later.ts";
import { HiddenReplies, Reply } from "./reply.tsx";

interface AnswersProps {
  post: Post;
  sort: ReplySort;
  onSort: (sort: ReplySort) => void;
}

/** Everything under a post: a box to answer it, and what others said. */
export function Answers({ post, sort, onSort }: AnswersProps) {
  const { person: me } = useMe();
  return (
    <>
      {me ? (
        // As tall as the box, so the replies don't move when it comes.
        <Suspense fallback={<div className="h-16.5 border-y border-line max-tablet:mx-4" />}>
          <ReplyBox post={post} />
        </Suspense>
      ) : (
        <SignInToReply />
      )}
      <section aria-label="Replies">
        <AnswersBar post={post} sort={sort} onSort={onSort} />
        <Pages
          key={sort}
          name={`${post.id} ${sort}`}
          failed="The replies didn’t load"
          skeleton={
            post.counts.replies > 0 ? (
              <FeedSkeleton count={Math.min(post.counts.replies, 4)} hasPhotos={false} />
            ) : (
              <NoReplies />
            )
          }
        >
          <Selective value={true}>
            <Replies post={post} sort={sort} />
          </Selective>
        </Pages>
      </section>
    </>
  );
}

function SignInToReply() {
  const signInFirst = useSignInFirst();
  return (
    <div className="flex items-center justify-between gap-4 border-y border-line py-3 text-14 text-ink-2 max-tablet:mx-4">
      <p className="text-pretty">
        Sign in to reply or like.{" "}
        {/* What the side column says to someone new, where there is one. */}
        <span className="desk:hidden">
          Everything posted here was written at least a week before anyone could read it.{" "}
          <Link to="/about" className="underline decoration-ink/30 underline-offset-2">
            How it works
          </Link>
        </span>
      </p>
      <Button size={32} onClick={() => signInFirst()}>
        Sign in
      </Button>
    </div>
  );
}

const SORTS = [
  { value: "relevant", label: "Most relevant" },
  { value: "recent", label: "Newest first" },
  { value: "likes", label: "Most liked" },
] as const satisfies { value: ReplySort; label: string }[];

/** The order of the replies, how many saw the post, and the ways to who did something with it. */
function AnswersBar({ post, sort, onSort }: AnswersProps) {
  const { person: me } = useMe();
  const { id, author, counts } = post;
  const params = { handle: author.handle, postId: id };
  const lists = [
    { to: "/$handle/post/$postId/quotes", count: counts.quotes, one: "quote" },
    { to: "/$handle/post/$postId/reposts", count: counts.reposts, one: "repost" },
    // Who liked it is only for its author.
    {
      to: "/$handle/post/$postId/likes",
      count: author.id === me?.id ? counts.likes : 0,
      one: "like",
    },
  ] as const;
  const shown = lists.filter(({ count }) => count > 0);
  const canSort = counts.replies > 1;
  // It opens with the second reply, so the first one makes way for it.
  const kind = canSort || shown.length > 0 || counts.views > 0 ? "bar" : "nothing";
  return (
    <Glide value={{ kind }}>
      {(now) =>
        now.kind === "bar" && (
          <div className="flex min-h-11 flex-wrap items-center text-14 whitespace-nowrap text-ink-2 max-tablet:px-4">
            {canSort && (
              <Menu
                alignOffset={-10}
                trigger={
                  <button
                    type="button"
                    aria-label={`Order of the replies: ${SORTS.find(({ value }) => value === sort)?.label}`}
                    className="press hit -ml-2.5 flex h-8 items-center gap-0.5 rounded-lg pr-1.5 pl-2.5 font-medium select-none hover:bg-fill hover:text-ink data-popup-open:bg-fill data-popup-open:text-ink"
                  >
                    {SORTS.find(({ value }) => value === sort)?.label}
                    <ChevronDownIcon className="text-ink-3" />
                  </button>
                }
              >
                <MenuChoice value={sort} onChange={onSort} options={SORTS} closeOnClick />
              </Menu>
            )}
            <span className="ml-auto flex flex-wrap gap-x-4 text-13 text-ink-3">
              {counts.views > 0 && (
                <span>
                  <Count value={counts.views} /> {counts.views === 1 ? "view" : "views"}
                </span>
              )}
              {shown.map(({ to, count, one }) => (
                <Link
                  key={to}
                  to={to}
                  params={params}
                  className="hit rounded-[3px] decoration-ink/30 underline-offset-2 hover:text-ink hover:underline"
                >
                  <Count value={count} /> {count === 1 ? one : `${one}s`}
                </Link>
              ))}
            </span>
          </div>
        )
      }
    </Glide>
  );
}

const NoReplies = () => <p className="py-14 text-center text-14 text-ink-3">No replies yet</p>;

function Replies({ post, sort }: { post: Post; sort: ReplySort }) {
  const list = useSuspenseInfiniteQuery(repliesQuery(post.id, sort));
  const fetched: ReplyItem[] = list.data.pages.flatMap(({ items }) => items);
  // What you just wrote opens at the top and stays there, whatever the order, because you are
  // looking for it. After a reload it has its place among the others.
  const allSent = useSentReplies();
  const sent = allSent
    .filter(({ to }) => to === post.id)
    .toReversed()
    .map(
      ({ reply }) =>
        fetched.find((item) => item.post.id === reply.id) ?? { post: reply, below: [], more: 0 },
    );
  const isSent = new Set(sent.map((item) => item.post.id));
  const items = [...sent, ...fetched.filter((item) => !isSent.has(item.post.id))];
  // The last page counts them. The ones hidden since then are still in the list.
  const hidden = items.filter(({ post: reply }) => !isGone(reply) && reply.mine.hidReply).length;
  const hiddenCount = (list.data.pages.at(-1)?.hidden ?? 0) + hidden;
  return (
    <SentReplies value={allSent}>
      <Rows
        name={`replies ${post.id} ${sort}`}
        items={items}
        keyOf={(item) => item.post.id}
        row={Reply}
      />
      {items.length === 0 && hiddenCount === 0 && <NoReplies />}
      <More query={list} skeleton={<FeedSkeleton count={2} hasPhotos={false} />}>
        <HiddenReplies id={post.id} count={hiddenCount} />
      </More>
    </SentReplies>
  );
}
