import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

import { More, Pages } from "#/features/feed/feed.tsx";
import { Selective } from "#/features/feed/fold.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { FeedSkeleton } from "#/features/feed/skeleton.tsx";
import { useSignInFirst } from "#/lib/changes.ts";
import { useMe } from "#/lib/me.ts";
import { usePendingReplies } from "#/lib/posts.ts";
import { type ReplySort, repliesQuery } from "#/lib/queries.ts";
import type { Post } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { Count } from "#/ui/count.tsx";
import { ChevronDownIcon } from "#/ui/icons.tsx";
import { Menu, MenuChoice } from "#/ui/menu.tsx";

import { Reply, type ReplyItem } from "./reply.tsx";

// With everything it takes to write, which readers do without.
const ReplyBox = lazy(() => import("./reply-box.tsx"));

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
        <Suspense>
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
      Sign in to reply or like.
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

/** The order of the replies, and the ways to who else did something with the post. */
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
  if (!canSort && shown.length === 0) return null;
  return (
    <div className="flex h-11 items-center text-14 text-ink-2 max-tablet:px-4">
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
      <span className="ml-auto flex gap-4 text-13 text-ink-3">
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
  );
}

const NoReplies = () => <p className="py-14 text-center text-14 text-ink-3">No replies yet</p>;

function Replies({ post, sort }: { post: Post; sort: ReplySort }) {
  const list = useSuspenseInfiniteQuery(repliesQuery(post.id, sort));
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
      <Rows
        name={`replies ${post.id} ${sort}`}
        items={items}
        keyOf={(item) => item.post.id}
        row={Reply}
      />
      {items.length === 0 && <NoReplies />}
      <More query={list} skeleton={<FeedSkeleton count={2} hasPhotos={false} />} />
    </>
  );
}
