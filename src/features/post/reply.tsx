import { useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  Suspense,
  use,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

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
import { type SentReply, useHidReply, useIsDeleting, usePending } from "#/lib/posts.ts";
import { hiddenRepliesQuery, repliesQuery } from "#/lib/queries.ts";
import { explain } from "#/lib/query-client.ts";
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

/** What you answered since the site was opened, anywhere. */
export const SentReplies = createContext<SentReply[]>([]);

interface Shown {
  post: Post | Gone;
  /** Says whom it answers, when that isn't right above it. */
  isApart: boolean;
}

interface Chain {
  /** A reply, what continues it, and then what you just answered to any of these. */
  chain: Shown[];
  /** How many more answers there are to all of them. */
  more: number;
}

const isDeleted = (post: Post | Gone) => isGone(post) && post.gone === "deleted";

function useChain({ post: first, below, more }: ReplyItem): Chain {
  const chain = [first, ...below].map((post): Shown => ({ post, isApart: false }));
  const has = (id: string) => chain.some(({ post }) => post.id === id);
  // Live events keep the numbers of every post current, so a new answer shows up here as well.
  const answers = new Map<string, number>();
  const count = (post: Post | Gone) => answers.set(post.id, isGone(post) ? 0 : post.counts.replies);
  for (const { post } of chain) count(post);
  for (const { to, reply, replies = 0 } of use(SentReplies)) {
    if (!has(to) || has(reply.id)) continue;
    answers.set(to, Math.max(answers.get(to) ?? 0, replies));
    chain.push({ post: reply, isApart: chain.at(-1)?.post.id !== to });
    count(reply);
  }
  if (isGone(first)) return { chain, more };
  const all = [...answers.values()].reduce((sum, number) => sum + number, 0);
  const shown = chain.slice(1).filter(({ post }) => !isDeleted(post)).length;
  return { chain, more: Math.max(0, all - shown) };
}

/** Whether something is shown after this one. */
const isFollowed = ({ chain, more }: Chain, index: number) =>
  more > 0 || chain.slice(index + 1).some(({ post }) => !isDeleted(post));

/** A reply and what follows it, held together by a line between their photos. */
export function Reply({ item }: { item: ReplyItem }) {
  const chain = useChain(item);
  // What answers a hidden reply goes along with it.
  const kind = useHasLeft(item.post) ? "nothing" : "answers";
  return (
    <>
      <Place post={item.post} hasAnswers={kind === "answers" && isFollowed(chain, 0)} />
      <Glide value={{ kind, chain }}>
        {(shown) => shown.kind === "answers" && <Below {...shown.chain} />}
      </Glide>
    </>
  );
}

function Below({ chain, more }: Chain) {
  return (
    <>
      {chain.slice(1).map(({ post, isApart }, index) => (
        <MakesRoom key={post.id} post={post}>
          <Place
            post={post}
            hasAnswers={isFollowed({ chain, more }, index + 1)}
            isApart={isApart}
          />
        </MakesRoom>
      ))}
      <Glide value={{ kind: more > 0 ? "more" : "nothing", chain, more }}>
        {(shown) => shown.kind === "more" && <MoreAnswers {...shown} />}
      </Glide>
    </>
  );
}

const JUST_NOW_MS = 1_000;

/** What was written just now opens. What someone comes back to is simply there. */
function MakesRoom({ post, children }: { post: Post | Gone; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const writtenAt = isGone(post) ? 0 : Date.parse(post.writtenAt);
  const open = useEffectEvent(() => {
    if (box.current && Date.now() - writtenAt < JUST_NOW_MS) void glide(box.current, 0);
  });
  useLayoutEffect(() => open(), []);
  return <div ref={box}>{children}</div>;
}

interface PlaceProps {
  post: Post | Gone;
  /** Whether there are answers to it, here or a press away. */
  hasAnswers: boolean;
  /** Whether the line goes on to something else. */
  goesOn?: boolean;
  isApart?: boolean;
}

/**
 * Where a reply is, or was. A deleted one keeps its place while there are answers under it, so that
 * those make sense. Otherwise it closes, and one that was put away here leaves a line for a moment.
 */
function Place({ post, hasAnswers, goesOn = false, isApart = false }: PlaceProps) {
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
    } catch (error) {
      toast(explain(error, "The replies didn’t load."), undefined, "note");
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

/** The answers that aren't shown yet, which open in place. */
function MoreAnswers({ chain, more }: Chain) {
  const client = useQueryClient();
  const posts = chain.map(({ post }) => post);
  const shownTo = (id: string) =>
    posts.filter((post) => !isGone(post) && post.replyTo?.id === id).length;
  // The last one first, because its answers go on where the line ends.
  const askable = posts
    .filter((post) => isGone(post) || post.counts.replies > shownTo(post.id))
    .toReversed();

  return (
    <OpensInPlace
      name={posts[0]?.id ?? ""}
      words={plural(more, "more reply", "more replies")}
      load={() =>
        Promise.all(
          askable.map(({ id }) => client.fetchInfiniteQuery(repliesQuery(id, "relevant"))),
        )
      }
    >
      {askable.map(({ id }, index) => (
        // One of them can get its first answer later, and is fetched then.
        <Suspense key={id}>
          <AnswersTo
            id={id}
            shown={posts}
            follows={id === posts.at(-1)?.id}
            isLast={index === askable.length - 1}
          />
        </Suspense>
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
      {items.map((item, index) => (
        <AnswerTo
          key={item.post.id}
          item={item}
          goesOn={!isLast || hasNextPage || index < items.length - 1}
          isApart={index > 0 || !follows}
        />
      ))}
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

interface AnswerToProps {
  item: ReplyItem;
  goesOn: boolean;
  isApart: boolean;
}

function AnswerTo({ item, goesOn, isApart }: AnswerToProps) {
  const { chain, more } = useChain(item);
  return (
    <div>
      {chain.map((shown, index) => (
        <MakesRoom key={shown.post.id} post={shown.post}>
          <Place
            post={shown.post}
            hasAnswers={isFollowed({ chain, more }, index)}
            goesOn={goesOn}
            isApart={index === 0 ? isApart : shown.isApart}
          />
        </MakesRoom>
      ))}
      {more > 0 && !isGone(item.post) && (
        <MoreRow>
          <Link {...postLink(item.post)} className={moreClass}>
            {plural(more, "more reply", "more replies")}
          </Link>
        </MoreRow>
      )}
    </div>
  );
}
