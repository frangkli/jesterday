import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { type ComponentProps, type ReactNode, type RefObject, useRef } from "react";

import { useSignInFirst } from "#/lib/changes.ts";
import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDayOnly, formatWeekday } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { plural } from "#/lib/plural.ts";
import { useLike, useSave } from "#/lib/posts.ts";
import { profileQuery } from "#/lib/queries.ts";
import { toast } from "#/lib/toast.ts";
import type { PlainPost, ReplyPolicy } from "#/shared/contract.ts";
import { useCompose } from "#/state/compose.tsx";
import { Count, formatCount } from "#/ui/count.tsx";
import { HeartIcon, MoreIcon, ReplyIcon, RepostIcon, SaveIcon } from "#/ui/icons.tsx";
import { createMenu, MenuTrigger } from "#/ui/menu-trigger.tsx";
import { Reveal } from "#/ui/reveal.tsx";

import { useIsSelective } from "./fold.tsx";
import { postLink } from "./row.tsx";

interface ActionProps extends ComponentProps<"button"> {
  /** Stays the same when it is on. `aria-pressed` says that. */
  label: string;
  count?: number;
  /** Stands in the place of the number. */
  note?: string;
  tone?: "plain" | "liked" | "reposted";
  on?: boolean;
  children: ReactNode;
}

const tones = {
  plain: {
    hover: "hover:text-ink data-popup-open:text-ink",
    halo: "group-hover/action:bg-fill group-data-popup-open/action:bg-fill",
    on: "text-ink",
  },
  liked: {
    hover: "hover:text-liked",
    halo: "group-hover/action:bg-liked-fill",
    on: "text-liked",
  },
  reposted: {
    hover: "hover:text-reposted data-popup-open:text-reposted",
    halo: "group-hover/action:bg-reposted-fill group-data-popup-open/action:bg-reposted-fill",
    on: "text-reposted",
  },
} as const;

/**
 * The icon sits on the text edge. The hover shape goes around the icon and its number as one
 * thing, and the area you can press is larger than both.
 */
function Action({
  label,
  count,
  note,
  tone = "plain",
  on,
  children,
  className,
  ...props
}: ActionProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "group/action relative flex h-8 items-center text-13 hover-fade outline-none select-none after:absolute after:-inset-x-2.75 after:-inset-y-1 touch:h-9 touch:narrow:after:-inset-x-3.25",
        on ? tones[tone].on : "text-ink-3",
        !on && tones[tone].hover,
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "absolute -inset-x-2 top-1/2 h-7 -translate-y-1/2 rounded-lg hover-fade group-hover/action:duration-0 group-focus-visible/action:outline-2 group-focus-visible/action:outline-focus group-data-popup-open/action:duration-0",
          tones[tone].halo,
        )}
      />
      <span className="relative flex size-4.5 items-center justify-center transition-[scale] duration-160 ease-out group-active/action:scale-88">
        {children}
      </span>
      {count !== undefined && (
        // The first one opens its own room, and the last one takes that along.
        <Reveal show={count > 0 || note !== undefined}>
          {note ? (
            <span className="relative pl-1 whitespace-nowrap">{note}</span>
          ) : (
            <Count value={count} className="relative pl-1" />
          )}
        </Reveal>
      )}
    </button>
  );
}

/** Two copies of one outline. The filled one springs in on top of the other, see `.filled`. */
const FilledIcon = ({ on, icon: Icon }: { on: boolean; icon: typeof HeartIcon }) => (
  <span className="relative block">
    <Icon />
    <Icon filled className="filled absolute inset-0" data-on={on || undefined} />
  </span>
);

const counted = (count: number, one: string, many?: string) =>
  plural(count, one, many).replace(String(count), formatCount(count));

export function LikeAction({ post, className }: { post: PlainPost; className?: string }) {
  const like = useLike();
  const { liked } = post.mine;
  return (
    <Action
      label={`Like. ${counted(post.counts.likes, "like")}`}
      aria-pressed={liked}
      count={post.counts.likes}
      tone="liked"
      on={liked}
      onClick={() => like(post)}
      className={className}
    >
      <FilledIcon on={liked} icon={HeartIcon} />
    </Action>
  );
}

/** Saves a post or takes it back, and says so, whichever way it was asked. */
export function useToggleSaved() {
  const save = useSave();
  const navigate = useNavigate();
  const signInFirst = useSignInFirst();
  return (post: PlainPost) => {
    if (signInFirst()) return;
    save(post, () => {
      if (post.mine.saved) toast("Removed from saved");
      else toast("Saved", { label: "View", onClick: () => void navigate({ to: "/saved" }) });
    });
  };
}

/** For someone who may not. */
export const WHO_CAN_REPLY: Record<ReplyPolicy, string> = {
  everyone: "You can’t reply to this.",
  following: "Only people the author follows can reply.",
  mentioned: "Only people mentioned in the post can reply.",
};

/** Puts the keyboard in the reply box of a post, or opens one over the page. */
export function useReplyTo() {
  const router = useRouter();
  const signInFirst = useSignInFirst();
  const { setAnswering } = useCompose();
  return (post: PlainPost) => {
    if (signInFirst(router.buildLocation(postLink(post)).href)) return;
    const field = document.querySelector<HTMLElement>(`[data-reply-field="${post.id}"]`);
    if (field) field.focus();
    else if (post.canReply) setAnswering(post);
    else toast(WHO_CAN_REPLY[post.replyPolicy], undefined, "note");
  };
}

function ReplyAction({ post, hasCount }: { post: PlainPost; hasCount?: boolean }) {
  const replyTo = useReplyTo();
  const { replies } = post.counts;
  return (
    <Action
      label={`Reply. ${counted(replies, "reply", "replies")}`}
      count={hasCount ? replies : undefined}
      onClick={() => replyTo(post)}
    >
      <ReplyIcon />
    </Action>
  );
}

/** What is in them is in repost-items.tsx and more-items.tsx. */
export const repostMenu = createMenu<RepostOptions>();
export const moreMenu = createMenu<MoreOptions>();

export interface RepostOptions {
  post: PlainPost;
  /** Another date is chosen beside the button that opened the menu. */
  button: RefObject<HTMLButtonElement | null>;
}

export interface MoreOptions {
  post: PlainPost;
  /** Where there is no button for it, saving is in here too. */
  canSave: boolean;
  /** Whether putting it away leaves a line where it is. */
  folds: boolean;
}

function RepostAction({ post }: { post: PlainPost }) {
  const clock = useClock();
  const button = useRef<HTMLButtonElement>(null);
  const { person: me } = useMe();
  const signInFirst = useSignInFirst();
  const { repost } = post.mine;
  const mine =
    repost &&
    (repost.live
      ? "You reposted this"
      : `Your repost goes out ${formatWeekday(new Date(repost.dueAt), clock)}`);
  const props = {
    label: `${mine ?? "Repost"}. ${counted(post.counts.reposts, "repost")}`,
    count: post.counts.reposts,
    tone: "reposted",
    on: repost?.live,
    // Green once it is on its way, with its day in the place of the number until it has gone up.
    note: repost && !repost.live ? formatDayOnly(new Date(repost.dueAt), clock) : undefined,
    children: <RepostIcon className={cn(repost && "text-reposted")} />,
  } as const;
  if (!me) return <Action {...props} onClick={() => signInFirst()} />;
  return (
    <MenuTrigger
      handle={repostMenu}
      payload={{ post, button }}
      tooltip={mine ?? undefined}
      trigger={<Action ref={button} data-repost {...props} />}
    />
  );
}

function MoreAction({ post, canSave = false }: { post: PlainPost; canSave?: boolean }) {
  const folds = useIsSelective();
  const client = useQueryClient();
  // The menu says whether you follow its author. By the time it opens, it knows.
  const prepare = () => void client.prefetchQuery(profileQuery(post.author.handle));
  return (
    <MenuTrigger
      handle={moreMenu}
      payload={{ post, canSave, folds }}
      trigger={
        <Action label="More" onPointerEnter={prepare} onFocus={prepare}>
          <MoreIcon />
        </Action>
      }
    />
  );
}

export function PostActions({ post, className }: { post: PlainPost; className?: string }) {
  const { saved } = post.mine;
  const toggleSaved = useToggleSaved();
  return (
    <div data-travels="actions" className={cn("flex items-center", className)}>
      {/* Each one starts a column, so the icons line up from post to post. */}
      <div className="-ml-[1.5px] grid grid-cols-[repeat(3,--spacing(20))] justify-items-start max-tablet:grid-cols-[repeat(3,--spacing(17))] max-narrow:grid-cols-[repeat(3,minmax(--spacing(12),max-content))] max-narrow:gap-x-2">
        <ReplyAction post={post} hasCount />
        <RepostAction post={post} />
        <LikeAction post={post} />
      </div>
      <div className="-mr-0.5 ml-auto flex gap-5.5">
        <Action label="Save" aria-pressed={saved} on={saved} onClick={() => toggleSaved(post)}>
          <FilledIcon on={saved} icon={SaveIcon} />
        </Action>
        <MoreAction post={post} />
      </div>
    </div>
  );
}

/**
 * For a reply: answer or like, beside the name instead of under the words, so a conversation is
 * mostly words. The hearts stand in one column, whatever their numbers.
 */
export function ReplyActions({ post, className }: { post: PlainPost; className?: string }) {
  return (
    <div className={cn("-mr-0.5 flex shrink-0 items-center gap-5 max-narrow:gap-3", className)}>
      <ReplyAction post={post} />
      <span className="w-10">
        <LikeAction post={post} />
      </span>
      <MoreAction post={post} canSave />
    </div>
  );
}
