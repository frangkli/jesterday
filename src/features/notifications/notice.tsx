import { Link, useRouter } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

import { PostActions, ReplyActions } from "#/features/feed/post-actions.tsx";
import { PartWords, PostBody, Quote } from "#/features/feed/post.tsx";
import { postLink, Row } from "#/features/feed/row.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { useClock } from "#/lib/clock.ts";
import { formatWait } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { settle } from "#/lib/motion.ts";
import { usePending } from "#/lib/posts.ts";
import type { Notification, Person, Post } from "#/shared/contract.ts";
import { bite } from "#/ui/avatar.tsx";
import { CalendarIcon, HeartIcon, PersonIcon, PollIcon, RepostIcon } from "#/ui/icons.tsx";
import { Age, Day } from "#/ui/time.tsx";
import { WaitLine } from "#/ui/wait-line.tsx";

const small = { className: "size-4.5", strokeWidth: 1.65 };
const DONE: Record<
  Exclude<Notification["kind"], keyof typeof SAID | "published">,
  { icon: ReactElement; words: string }
> = {
  like: { icon: <HeartIcon filled className="text-liked" />, words: "liked your post" },
  repost: { icon: <RepostIcon className="text-reposted" />, words: "reposted your post" },
  follow: { icon: <PersonIcon {...small} />, words: "followed you" },
  tag: { icon: <PersonIcon {...small} />, words: "tagged you in a photo" },
  poll: { icon: <PollIcon {...small} />, words: "has the result of a poll you voted in" },
};

/** One row, on the same columns as a post: who on the left, what happened, and when on the right. */
export function NoticeRow({ item: notice }: { item: Notification }) {
  switch (notice.kind) {
    case "published":
      return <WentOut notice={notice} />;
    case "reply":
    case "mention":
    case "quote":
    case "post":
      return <Answer notice={notice} kind={notice.kind} />;
    case "like":
    case "repost":
    case "follow":
    case "tag":
    case "poll":
      return <Done notice={notice} {...DONE[notice.kind]} />;
  }
}

/** How long something is in sight before it no longer counts as new. */
const SEEN_MS = 1_500;

/** The mark of a new one goes once it has been looked at, whatever the server says by then. */
function useIsNew(row: RefObject<HTMLElement | null>, { unread, at }: Notification) {
  const [isNew, setNew] = useState(unread);
  const [last, setLast] = useState(at);
  // One more like, and it is new again.
  if (last !== at) {
    setLast(at);
    setNew(unread);
  }
  useEffect(() => {
    if (!isNew || !row.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isInSight = false;
    const look = () => {
      clearTimeout(timer);
      if (isInSight && !document.hidden) timer = setTimeout(() => setNew(false), SEEN_MS);
    };
    const observer = new IntersectionObserver((entries) => {
      isInSight = entries.at(-1)?.isIntersecting ?? false;
      look();
    });
    observer.observe(row.current);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", look);
    };
  }, [isNew, row]);
  return isNew;
}

interface FrameProps {
  notice: Notification;
  label: string;
  children: ReactNode;
  className?: string;
}

/** What every one has: a mark while it is new, and a place it leads to. */
function Frame({ notice, label, children, className }: FrameProps) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const isNew = useIsNew(box, notice);
  const { person: me } = useMe();
  const { post, people, total } = notice;
  const [first] = people;

  // The row opens its post by itself. This is for followers, who bring none.
  const onClick = ({ target }: MouseEvent) => {
    if (post || !first || !me || !(target instanceof Element) || target.closest("a, button"))
      return;
    if (getSelection()?.toString()) return;
    void router.navigate(
      total > 1
        ? { to: "/$handle/followers", params: { handle: me.handle } }
        : { to: "/$handle", params: { handle: first.handle } },
    );
  };
  return (
    <div ref={box} onClick={onClick}>
      <Row post={post ?? undefined} label={label} className={className}>
        {/* In a column of its own, so they line up whoever is beside them. */}
        <AnimatePresence initial={false}>
          {isNew && (
            <m.span
              role="img"
              aria-label="New"
              className="absolute top-7.75 -left-1 size-1.5 rounded-full bg-liked max-tablet:left-1.25"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
            />
          )}
        </AnimatePresence>
        {children}
      </Row>
    </div>
  );
}

const DAY = 86_400_000;

/**
 * The moment someone waited for. The post is there as everybody sees it now, with what people make
 * of it. Once someone knows, and a day has gone by, it is a line like the others.
 */
function WentOut({ notice }: { notice: Notification }) {
  const { person: me } = useMe();
  const clock = useClock();
  const [isFresh] = useState(
    () => notice.unread || clock.now.getTime() - Date.parse(notice.at) < DAY,
  );
  const { post, at } = notice;
  if (!post) return null;
  const isRepost = post.author.id !== me?.id;
  const title = isRepost ? "Your repost went out" : "Your post went out";
  return (
    <Frame notice={notice} label={`${title}: ${post.parts[0]?.text ?? ""}`}>
      <span
        className={
          isFresh
            ? "flex size-10 shrink-0 items-center justify-center rounded-full bg-solid text-on-solid"
            : "flex size-10 shrink-0 items-center justify-center text-ink-3"
        }
      >
        <CalendarIcon {...(isFresh ? {} : small)} />
      </span>
      <div className="min-w-0 grow">
        <p className="flex items-baseline gap-x-1.5 text-15 max-narrow:flex-wrap">
          <span className="font-strong">{title}</span>
          <Age at={at} className="shrink-0 text-14 text-ink-3" />
          {!isRepost && !isFresh && (
            <span className="ml-auto shrink-0 pl-2 text-13 text-ink-3">
              Written <Day at={post.writtenAt} />
            </span>
          )}
        </p>
        {!isRepost && isFresh && (
          <p className="mt-0.5 mb-1.5 flex items-center gap-x-2.5 text-13 whitespace-nowrap text-ink-3 max-narrow:flex-wrap max-narrow:gap-x-1.5">
            <span>
              <span className="max-narrow:sr-only">Written </span>
              <Day at={post.writtenAt} />
            </span>
            <WaitLine over={1} className="grow">
              {formatWait(new Date(post.writtenAt), new Date(at), clock)}
            </WaitLine>
            <Day at={at} className="ml-auto" />
          </p>
        )}
        {isFresh ? (
          <PostNow post={post} isRepost={isRepost} />
        ) : (
          <div className="pb-1.5">
            <Excerpt post={post} />
          </div>
        )}
      </div>
    </Frame>
  );
}

function PostNow({ post: cached, isRepost }: { post: Post; isRepost: boolean }) {
  const post = usePending(cached);
  if (isRepost) return <Quote quote={post} />;
  return (
    <>
      <PostBody post={post} />
      <PostActions post={post} className="mt-0.5" />
    </>
  );
}

const SAID = {
  reply: "replied",
  mention: "mentioned you",
  quote: "quoted you",
  post: "posted",
} as const;

/** Their own words are what you came for, and answering them is what comes next. */
function Answer({ notice, kind }: { notice: Notification; kind: keyof typeof SAID }) {
  return notice.post && <AnswerRow notice={notice} post={notice.post} words={SAID[kind]} />;
}

function AnswerRow({
  notice,
  post: cached,
  words,
}: {
  notice: Notification;
  post: Post;
  words: string;
}) {
  const post = usePending(cached);
  const { author, parts } = post;
  return (
    <Frame
      notice={notice}
      label={`${author.name} ${words}: ${parts[0]?.text ?? ""}`}
      className="pt-3.5 pb-3.5"
    >
      <PersonAvatar person={author} size={40} className="self-start" />
      <div className="min-w-0 grow">
        <div className="flex items-center gap-1.5 text-15">
          <PersonName person={author} />
          <span className="shrink-0">{words}</span>
          <Age at={notice.at} className="shrink-0 text-14 text-ink-3 max-narrow:hidden" />
          <ReplyActions post={post} className="-my-1.5 ml-auto pl-3 max-narrow:pl-1" />
        </div>
        <PostBody post={post} />
      </div>
    </Frame>
  );
}

/** In the middle of a sentence a long name goes on in the next line. */
const wrapping = "whitespace-normal! wrap-anywhere";

interface DoneProps {
  notice: Notification;
  icon: ReactElement;
  words: string;
}

/** Whoever is named first is in front. Two are shown when both have a photo. */
function Faces({ people: [front, behind] }: { people: Person[] }) {
  if (!front) return null;
  if (!behind?.avatar) return <PersonAvatar person={front} size={40} className="self-start" />;
  return (
    <span className="relative flex size-10 shrink-0 self-start">
      <PersonAvatar
        person={behind}
        size={28}
        className="absolute! top-0 left-0"
        style={bite(26, 26, 16)}
      />
      <PersonAvatar person={front} size={28} className="absolute right-0 bottom-0" />
    </span>
  );
}

/** Someone did something, or several people did the same thing on one day. */
function Done({ notice, icon, words }: DoneProps) {
  const { total, post, at, key } = notice;
  // Those with a photo first, so the faces belong to the names beside them.
  const people = notice.people.toSorted((a, b) => Number(!a.avatar) - Number(!b.avatar));
  const [first, second] = people;
  const [isOpen, setOpen] = useState(false);
  const names = `people-${key}`;
  if (!first) return null;
  return (
    <Frame
      notice={notice}
      label={`${first.name}${total > 1 ? ` and ${total - 1} more` : ""} ${words}`}
      className="pt-3.5 pb-3.5"
    >
      <Faces people={people} />
      <div className={post ? "min-w-0 grow" : "min-w-0 grow pt-2.5"}>
        <div className="flex items-baseline justify-between gap-4">
          <p className="min-w-0 text-15 text-pretty">
            <PersonName person={first} className={wrapping} />
            {second && total === 2 && (
              <>
                {" "}
                and <PersonName person={second} className={wrapping} />
              </>
            )}
            {total > 2 && (
              <>
                {" "}
                and{" "}
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={names}
                  onClick={() => setOpen(!isOpen)}
                  className="hit rounded-[3px] font-strong decoration-ink/30 underline-offset-2 hover:underline"
                >
                  {total - 1} others
                </button>
              </>
            )}{" "}
            {words}
          </p>
          <span className="flex shrink-0 items-baseline gap-2 text-14 text-ink-3 [&_svg]:self-center">
            {icon}
            <Age at={at} className="min-w-7 text-right" />
          </span>
        </div>
        {post && <Excerpt post={post} />}
        <AnimatePresence initial={false}>
          {isOpen && (
            <m.div
              id={names}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={settle}
              // Clipped only where it opens, so that nothing cuts off a focus ring at the side.
              className="overflow-y-clip"
            >
              <Everyone notice={notice} />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </Frame>
  );
}

/** Yours only remind you which post it was. */
const Excerpt = ({ post }: { post: Post }) => (
  <p dir="auto" className="mt-0.5 truncate text-14 text-ink-3">
    <PartWords part={post.parts[0]} />
  </p>
);

/** Who they are, as far as they came along. The page with all of them is a press away. */
function Everyone({ notice: { kind, people, total, post } }: { notice: Notification }) {
  const handle = useMe().person?.handle ?? "";
  const all = post
    ? ({
        to: kind === "repost" ? "/$handle/post/$postId/reposts" : "/$handle/post/$postId/likes",
        params: postLink(post).params,
      } as const)
    : ({ to: "/$handle/followers", params: { handle } } as const);
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-1 pt-2.5 pb-1 max-narrow:grid-cols-1">
      {people.map((person) => (
        <li key={person.id} className="flex h-8 min-w-0 items-center gap-2 text-14">
          <PersonAvatar person={person} size={28} />
          <PersonName person={person} className="font-medium!" />
        </li>
      ))}
      {total > people.length && (
        <li className="flex h-8 items-center">
          <Link
            {...all}
            className="hit rounded-[3px] text-14 text-ink-3 underline-offset-2 hover:text-ink hover:underline"
          >
            See all {total}
          </Link>
        </li>
      )}
    </ul>
  );
}
