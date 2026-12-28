import { useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { createContext, type ReactNode, use, useLayoutEffect, useRef, useState } from "react";

import { More } from "#/features/feed/feed.tsx";
import { FoldLine, useFold } from "#/features/feed/fold.tsx";
import { ReplyActions } from "#/features/feed/post-actions.tsx";
import { GONE, People, PostAge, PostBody } from "#/features/feed/post.tsx";
import { postLink, Row } from "#/features/feed/row.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { FeedSkeleton } from "#/features/feed/skeleton.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { useIsClosing } from "#/lib/people.ts";
import { plural } from "#/lib/plural.ts";
import { useHidReply, useIsDeleting, usePending } from "#/lib/posts.ts";
import { hiddenRepliesQuery, repliesQuery } from "#/lib/queries.ts";
import { toast } from "#/lib/toast.ts";
import type { Gone, Post } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { Glide, glide } from "#/ui/glide.tsx";

export interface ReplyItem {
  post: Post | Gone;
  /** What continues it in place, usually the author answering. */
  below: (Post | Gone)[];
  /** How many more there are below that. */
  more: number;
}

/** Whether this is the list of replies that were hidden. */
const AreHidden = createContext(false);

/** A reply is among the hidden ones or among the others. This one was here until you changed that. */
function useHasLeft(post: Post | Gone) {
  const hid = useHidReply(post);
  return hid !== undefined && hid !== use(AreHidden);
}

/** A reply and what follows it, held together by a line between their photos. */
export function Reply({ item }: { item: ReplyItem }) {
  const { post, below, more } = item;
  // What answers a hidden reply goes along with it.
  const kind = useHasLeft(post) ? "nothing" : "answers";
  return (
    <>
      <Place post={post} hasAnswers={kind === "answers" && below.length + more > 0} />
      <Glide value={{ kind, item }}>
        {(shown) => shown.kind === "answers" && <Below {...shown.item} />}
      </Glide>
    </>
  );
}

function Below({ post, below, more }: ReplyItem) {
  const hasMore = more > 0;
  return (
    <>
      {below.map((answer, index) => (
        <Place key={answer.id} post={answer} hasAnswers={index < below.length - 1 || hasMore} />
      ))}
      {hasMore && <MoreAnswers chain={[post, ...below]} count={more} />}
    </>
  );
}

interface PlaceProps {
  post: Post | Gone;
  /** Whether there are answers to it, here or a press away. */
  hasAnswers: boolean;
  /** Whether the line goes on to something else. */
  goesOn?: boolean;
  /** Says whom it answers, when that isn't right above it. */
  isApart?: boolean;
}

/**
 * Where a reply is, or was. A deleted one keeps its place while there are answers under it, so that
 * those make sense. Otherwise it closes, and one that was put away here leaves a line for a moment.
 */
function Place({ post, hasAnswers, goesOn = false, isApart = false }: PlaceProps) {
  const isJoined = hasAnswers || goesOn;
  const isDeleting = useIsDeleting(post.id);
  const isClosing = useIsClosing(isGone(post) ? "" : post.author.id, true);
  const hasLeft = useHasLeft(post);
  const fold = useFold(post.id);
  const isDeleted = isDeleting || (isGone(post) && post.gone === "deleted");
  let kind = "shown";
  if (isDeleted) kind = hasAnswers ? "deleted" : "nothing";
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
  <span
    className={cn("absolute left-[31px] w-0.5 bg-ring-strong max-tablet:left-[35px]", className)}
  />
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
          <ReplyActions post={post} className="-my-1.5 ml-auto pl-3 max-[359px]:pl-1" />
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

/** What someone asked for. It is still there when they come back to the page. */
const opened = new Set<string>();

interface OpensInPlaceProps {
  name: string;
  /** Says what there is. */
  words: string;
  load: () => Promise<unknown>;
  children: ReactNode;
}

/** A row that fetches something when it is pressed, and then opens into it. */
function OpensInPlace({ name, words, load, children }: OpensInPlaceProps) {
  const [isOpen, setOpen] = useState(opened.has(name));
  const [isLoading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<number>(null);

  useLayoutEffect(() => {
    if (!isOpen || !box.current || from.current === null) return;
    void glide(box.current, from.current);
    from.current = null;
  }, [isOpen]);

  const open = async () => {
    setLoading(true);
    try {
      await load();
      opened.add(name);
      from.current = box.current?.offsetHeight ?? 0;
      setOpen(true);
    } catch {
      toast("The replies didn’t load. Check your connection.", undefined, "note");
    }
    setLoading(false);
  };

  return (
    <div ref={box}>
      {isOpen ? (
        children
      ) : (
        <MoreRow>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void open()}
            className={moreClass}
          >
            {isLoading ? "Loading…" : words}
          </button>
        </MoreRow>
      )}
    </div>
  );
}

/** At the end of the replies: the ones that whoever started the conversation hid, for who asks. */
export function HiddenReplies({ id, count }: { id: string; count: number }) {
  const client = useQueryClient();
  if (count === 0) return null;
  return (
    <OpensInPlace
      name={`hidden ${id}`}
      words={plural(count, "hidden reply", "hidden replies")}
      load={() => client.fetchInfiniteQuery(hiddenRepliesQuery(id))}
    >
      <h2 className="pt-5 pb-1 text-13 text-ink-3 max-tablet:px-4">Hidden replies</h2>
      <AreHidden value={true}>
        <HiddenList id={id} />
      </AreHidden>
    </OpensInPlace>
  );
}

function HiddenList({ id }: { id: string }) {
  const list = useSuspenseInfiniteQuery(hiddenRepliesQuery(id));
  return (
    <>
      <Rows
        name={`hidden ${id}`}
        items={list.data.pages.flatMap(({ items }) => items)}
        keyOf={({ post }) => post.id}
        row={Reply}
      />
      <More query={list} skeleton={<FeedSkeleton count={2} hasPhotos={false} />} />
    </>
  );
}

interface MoreAnswersProps {
  /** The reply and what is shown under it. Any of them can have more answers. */
  chain: (Post | Gone)[];
  count: number;
}

/** The answers that aren't shown yet, which open in place. */
function MoreAnswers({ chain, count }: MoreAnswersProps) {
  const client = useQueryClient();
  // The last one first, because its answers go on where the line ends.
  const askable = chain
    .filter((post, index) => isGone(post) || post.counts.replies > (chain[index + 1] ? 1 : 0))
    .toReversed();

  return (
    <OpensInPlace
      name={chain[0]?.id ?? ""}
      words={plural(count, "more reply", "more replies")}
      load={() =>
        Promise.all(
          askable.map(({ id }) => client.fetchInfiniteQuery(repliesQuery(id, "relevant"))),
        )
      }
    >
      {askable.map(({ id }, index) => (
        <AnswersTo
          key={id}
          id={id}
          shown={chain}
          follows={id === chain.at(-1)?.id}
          isLast={index === askable.length - 1}
        />
      ))}
    </OpensInPlace>
  );
}

const moreClass =
  "hover-fade flex h-10 w-full items-center rounded-xl pl-16 text-14 text-ink-2 select-none hover:bg-fill hover:text-ink touch:h-11 max-tablet:rounded-none max-tablet:pl-17";

/** Where the line ends, with a way to go on. */
const MoreRow = ({ children }: { children: ReactNode }) => (
  <div className="relative -mx-3 after:absolute after:right-3 after:bottom-0 after:left-16 after:h-px after:bg-line max-tablet:mx-0 max-tablet:after:right-4 max-tablet:after:left-17">
    {children}
  </div>
);

interface AnswersToProps {
  id: string;
  /** What is on the page already. */
  shown: (Post | Gone)[];
  /** Whether it is right above, so the first answer goes on from it. */
  follows: boolean;
  /** Whether the line ends with these. */
  isLast: boolean;
}

function AnswersTo({ id, shown, follows, isLast }: AnswersToProps) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery(
    repliesQuery(id, "relevant"),
  );
  const known = new Set(shown.map((post) => post.id));
  const items = data.pages.flatMap((page) => page.items).filter(({ post }) => !known.has(post.id));
  return (
    <>
      {items.map(({ post, below, more }, index) => {
        const goesOn = !isLast || hasNextPage || index < items.length - 1;
        return (
          <div key={post.id}>
            <Place
              post={post}
              hasAnswers={below.length > 0 || more > 0}
              goesOn={goesOn}
              isApart={index > 0 || !follows}
            />
            {below.map((answer, at) => (
              <Place
                key={answer.id}
                post={answer}
                hasAnswers={at < below.length - 1 || more > 0}
                goesOn={goesOn}
              />
            ))}
            {more > 0 && !isGone(post) && (
              <MoreRow>
                <Link {...postLink(post)} className={moreClass}>
                  {plural(more, "more reply", "more replies")}
                </Link>
              </MoreRow>
            )}
          </div>
        );
      })}
      {hasNextPage && (
        <MoreRow>
          <Button
            variant="quiet"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className={moreClass}
          >
            {isFetchingNextPage ? "Loading…" : "Show more"}
          </Button>
        </MoreRow>
      )}
    </>
  );
}
