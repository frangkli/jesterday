import { useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type MouseEvent, type ReactElement, useEffect } from "react";

import { FeedSkeleton, More, Pages } from "#/features/feed/feed.tsx";
import { MediaWords } from "#/features/feed/post.tsx";
import { postLink } from "#/features/feed/row.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { api } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { refreshMe } from "#/lib/me.ts";
import { quick } from "#/lib/motion.ts";
import { notificationsQuery } from "#/lib/queries.ts";
import type { Notification } from "#/shared/contract.ts";
import { PageHeader } from "#/shell/page-header.tsx";
import { bite } from "#/ui/avatar.tsx";
import { Empty } from "#/ui/empty.tsx";
import {
  HeartIcon,
  PersonIcon,
  PollIcon,
  ReplyIcon,
  RepostIcon,
  CalendarIcon,
} from "#/ui/icons.tsx";
import { Tabs } from "#/ui/tabs.tsx";
import { Age } from "#/ui/time.tsx";

const small = { className: "size-4.5", strokeWidth: 1.65 };
const KINDS: Record<Notification["kind"], { icon: ReactElement; words: string }> = {
  like: { icon: <HeartIcon filled className="text-liked" />, words: "liked your post" },
  repost: { icon: <RepostIcon className="text-reposted" />, words: "reposted your post" },
  follow: { icon: <PersonIcon {...small} />, words: "followed you" },
  reply: { icon: <ReplyIcon />, words: "replied to you" },
  mention: { icon: <ReplyIcon />, words: "mentioned you" },
  quote: { icon: <ReplyIcon />, words: "quoted your post" },
  tag: { icon: <PersonIcon {...small} />, words: "tagged you in a photo" },
  published: { icon: <CalendarIcon {...small} />, words: "Your post went out" },
  poll: { icon: <PollIcon {...small} />, words: "has the result of a poll you voted in" },
};

const ANSWERS = new Set<Notification["kind"]>(["reply", "mention", "quote"]);

export function Notifications({ tab }: { tab: "all" | "mentions" }) {
  const client = useQueryClient();
  // Opening the page clears the count. The dots stay until the next time it is fetched.
  useEffect(() => {
    void api.notifications.seen().then(
      () => refreshMe(client),
      () => {},
    );
  }, [client]);

  return (
    <>
      <PageHeader>
        <h1 className="sr-only">Notifications</h1>
        <Tabs
          value={tab}
          tabs={[
            {
              value: "all",
              label: "Notifications",
              link: <Link to="/notifications" search={{ tab: undefined }} replace />,
            },
            {
              value: "mentions",
              label: "Mentions",
              link: <Link to="/notifications" search={{ tab: "mentions" }} replace />,
            },
          ]}
        />
      </PageHeader>
      <Pages
        key={tab}
        name={tab}
        failed="Your notifications didn’t load"
        skeleton={<FeedSkeleton />}
      >
        <Notices tab={tab} />
      </Pages>
    </>
  );
}

function Notices({ tab }: { tab: "all" | "mentions" }) {
  const list = useSuspenseInfiniteQuery(notificationsQuery(tab));
  const notices = list.data.pages.flatMap(({ items }) => items);
  if (notices.length === 0)
    return (
      <Empty title="Nothing yet">
        {tab === "all"
          ? "When someone likes, reposts or answers something of yours, you’ll hear it here."
          : "When someone mentions you, you’ll find it here."}
      </Empty>
    );
  return (
    <>
      <Rows
        name={`notifications ${tab}`}
        items={notices}
        keyOf={({ key }) => key}
        row={NoticeRow}
      />
      <More query={list} skeleton={<FeedSkeleton count={2} />} />
    </>
  );
}

/** On the same columns as a post: who on the left, what happened, and when on the right. */
function NoticeRow({ item: notice }: { item: Notification }) {
  const router = useRouter();
  const { icon, words } = KINDS[notice.kind];
  const { kind, post, people, total } = notice;
  // About your own post going out there is nobody to name.
  const [first, second] = kind === "published" ? [] : people;
  const [part] = post?.parts ?? [];

  const onClick = ({ target }: MouseEvent) => {
    if (!(target instanceof Element) || target.closest("a") || getSelection()?.toString()) return;
    if (post) void router.navigate(postLink(post));
    else if (first) void router.navigate({ to: "/$handle", params: { handle: first.handle } });
  };

  return (
    <article
      onClick={onClick}
      className="relative flex gap-3 py-3.5 after:absolute after:right-0 after:bottom-0 after:left-13 after:h-px after:bg-line max-tablet:px-4 max-tablet:after:right-4 max-tablet:after:left-17"
    >
      {/* In a column of their own, so they line up whoever is beside them. */}
      <AnimatePresence initial={false}>
        {notice.unread && (
          <m.span
            role="img"
            aria-label="Unread"
            className="absolute top-[31px] -left-4 size-1.5 rounded-full bg-liked max-tablet:left-[5px]"
            exit={{ scale: 0, opacity: 0 }}
            transition={quick}
          />
        )}
      </AnimatePresence>
      <span className="relative flex size-10 shrink-0 items-center justify-center text-ink-3">
        {first && second && (
          <>
            <PersonAvatar
              person={first}
              size={28}
              className="absolute top-0 left-0"
              style={bite(26, 26, 16)}
            />
            <PersonAvatar person={second} size={28} className="absolute right-0 bottom-0" />
          </>
        )}
        {first && !second && <PersonAvatar person={first} size={40} />}
        {!first && icon}
      </span>

      <div className={cn("min-w-0 grow", !post && "self-center")}>
        <div className="flex items-baseline justify-between gap-4">
          <p className="min-w-0 text-15 text-pretty">
            {first && <PersonName person={first} />}
            {second && total === 2 && (
              <>
                {" "}
                and <PersonName person={second} />
              </>
            )}
            {total > 2 && ` and ${total - 1} others`} {words}
          </p>
          <span className="flex shrink-0 items-baseline gap-2 text-14 text-ink-3 [&_svg]:self-center">
            {first && icon}
            <Age at={notice.at} className="min-w-7 text-right" />
          </span>
        </div>
        {post && (
          <p
            className={cn(
              // Their own words are what you came for. Yours only remind you which post it was.
              ANSWERS.has(kind)
                ? "text-15 text-pretty wrap-break-word"
                : "mt-0.5 truncate text-14 text-ink-3",
            )}
          >
            {part?.text || <MediaWords part={part} />}
          </p>
        )}
      </div>
    </article>
  );
}
