import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { DateMenu } from "#/features/composer/date-menu.tsx";
import { REPLY_POLICIES } from "#/features/composer/reply-policy.tsx";
import { listPicker } from "#/features/lists/open-dialogs.ts";
import { askToBlock } from "#/features/people/ask-to-block.ts";
import { askReason } from "#/features/report/ask-reason.ts";
import { copyLink } from "#/lib/copy.ts";
import { formatWeekday } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { useBlock, useFollow, useMute, usePendingPerson } from "#/lib/people.ts";
import {
  useHidePost,
  useHideReply,
  useMuteConversation,
  usePending,
  usePin,
  useReplyPolicy,
  useReportPost,
  useRepost,
  useUntag,
} from "#/lib/posts.ts";
import { profileQuery } from "#/lib/queries.ts";
import type { Person, PlainPost, Profile, ReplyPolicy } from "#/shared/contract.ts";
import { defaultDue } from "#/shared/schedule.ts";
import { useClock } from "#/state/clock.ts";
import { useCompose } from "#/state/compose.tsx";
import {
  BellOffIcon,
  BlockIcon,
  EyeIcon,
  EyeOffIcon,
  FlagIcon,
  FollowIcon,
  LinkIcon,
  ListsIcon,
  MuteIcon,
  PinIcon,
  QuoteIcon,
  ShareIcon,
  SmallCalendarIcon,
  SmallCloseIcon,
  SmallPersonIcon,
  SmallReplyIcon,
  SmallRepostIcon,
  SmallSaveIcon,
  SmallTrashIcon,
  UnfollowIcon,
} from "#/ui/icons.tsx";
import { MenuChoice, MenuItem, MenuSeparator, SharedMenu, SubMenu } from "#/ui/menu.tsx";
import { toast } from "#/ui/toast.ts";

import { useAskToDelete, useAskToUnrepost } from "./deletion.tsx";
import { type Fold, foldPost } from "./fold.tsx";
import {
  type MoreOptions,
  moreMenu,
  type RepostOptions,
  repostMenu,
  useToggleSaved,
} from "./post-actions.tsx";
import { postLink } from "./row.tsx";

/** The menus under every post, once for the whole page. */
export function PostMenus() {
  const [choosing, setChoosing] = useState<RepostOptions | null>(null);
  const [isChoosing, setIsChoosing] = useState(false);
  return (
    <>
      <SharedMenu handle={repostMenu} alignOffset={-8} className="min-w-64">
        {(options) =>
          options && (
            <RepostItems
              key={options.post.id}
              post={options.post}
              onChooseDay={() => {
                setChoosing(options);
                setIsChoosing(true);
              }}
            />
          )
        }
      </SharedMenu>
      <SharedMenu handle={moreMenu} align="end" alignOffset={-8}>
        {(options) => options && <MoreItems key={options.post.id} {...options} />}
      </SharedMenu>
      {choosing && (
        <RepostDay
          key={choosing.post.id}
          {...choosing}
          open={isChoosing}
          onOpenChange={setIsChoosing}
        />
      )}
    </>
  );
}

/**
 * What it was when it was first there. A menu keeps its words until it has gone, also when what was
 * chosen in it has already changed them.
 */
function useFirst<Value>(value: Value) {
  const [first, setFirst] = useState(value);
  if (first !== undefined || value === undefined) return first;
  setFirst(value);
  return value;
}

/** Schedules a repost and says when it goes out. */
function useRepostOn() {
  const clock = useClock();
  const navigate = useNavigate();
  const repost = useRepost();
  return (post: PlainPost, due: Date) =>
    repost(post, due, () =>
      toast(`Repost goes out ${formatWeekday(due, clock)}`, {
        label: "View",
        onClick: () => void navigate({ to: "/scheduled" }),
      }),
    );
}

interface RepostItemsProps {
  post: PlainPost;
  onChooseDay: () => void;
}

function RepostItems({ post: opened, onChooseDay }: RepostItemsProps) {
  const post = useFirst(usePending(opened));
  const { repost } = post.mine;
  const clock = useClock();
  const navigate = useNavigate();
  const compose = useCompose();
  const repostOn = useRepostOn();
  const askToUnrepost = useAskToUnrepost();
  const due = defaultDue(clock.now);
  return (
    <>
      {!repost && (
        <>
          <MenuItem
            icon={<SmallRepostIcon />}
            detail={formatWeekday(due, clock)}
            onClick={() => repostOn(post, due)}
          >
            Repost
          </MenuItem>
          <MenuItem icon={<SmallCalendarIcon />} onClick={onChooseDay}>
            Repost on another day
          </MenuItem>
        </>
      )}
      {repost && !repost.live && (
        <MenuItem
          icon={<SmallCalendarIcon />}
          detail={formatWeekday(new Date(repost.dueAt), clock)}
          onClick={() => void navigate({ to: "/scheduled" })}
        >
          Repost goes out
        </MenuItem>
      )}
      <MenuItem icon={<QuoteIcon />} onClick={() => compose.open({ quote: post })}>
        Quote
      </MenuItem>
      {repost && (
        <>
          <MenuSeparator />
          <MenuItem icon={<SmallCloseIcon />} danger onClick={() => askToUnrepost(post)}>
            Delete your repost
          </MenuItem>
        </>
      )}
    </>
  );
}

interface RepostDayProps extends RepostOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Another day for a repost, chosen as it is for a post. */
function RepostDay({ post, button, ...menu }: RepostDayProps) {
  const [day, setDay] = useState(() => defaultDue(new Date()));
  const repostOn = useRepostOn();
  return (
    <DateMenu
      {...menu}
      value={day}
      onChange={setDay}
      onDone={(due) => repostOn(post, due)}
      doneLabel="Repost"
      anchor={button}
      align="start"
      below={{ side: 4, align: -8 }}
      above={{ side: 4, align: -8 }}
      // The post it belongs to is still above it, so it may lie over the button.
      mayCover
      returnTo={() => button.current}
    />
  );
}

function MoreItems({ post: opened, canSave, folds }: MoreOptions) {
  const post = useFirst(usePending(opened));
  const { person: me } = useMe();
  const router = useRouter();
  const toggleSaved = useToggleSaved();
  const isMine = post.author.id === me?.id;
  const { href } = router.buildLocation(postLink(post));

  return (
    <>
      <MenuItem icon={<LinkIcon />} onClick={() => void copyLink(href)}>
        Copy link
      </MenuItem>
      {"share" in navigator && (
        <MenuItem
          icon={<ShareIcon />}
          // Closing what the device shows is not a failure.
          onClick={() =>
            void navigator.share({ url: new URL(href, location.origin).href }).catch(() => {})
          }
        >
          Share
        </MenuItem>
      )}
      {canSave && me && (
        <MenuItem
          icon={<SmallSaveIcon filled={post.mine.saved} />}
          onClick={() => toggleSaved(post)}
        >
          {post.mine.saved ? "Remove from saved" : "Save"}
        </MenuItem>
      )}
      {me && <MenuSeparator />}
      {me && (isMine ? <OwnItems post={post} /> : <OthersItems post={post} folds={folds} />)}
    </>
  );
}

const NOW_CAN_REPLY: Record<ReplyPolicy, string> = {
  everyone: "Everyone can reply now",
  following: "Only people you follow can reply now",
  mentioned: "Only people you mention can reply now",
};

function OwnItems({ post }: { post: PlainPost }) {
  const pin = usePin();
  const setReplyPolicy = useReplyPolicy();
  const askToDelete = useAskToDelete();
  const { pinned } = post.mine;
  return (
    <>
      {post.kind === "post" && (
        <>
          <MenuItem
            icon={<PinIcon />}
            onClick={() => pin(post, () => toast(pinned ? "Unpinned" : "Pinned to your profile"))}
          >
            {pinned ? "Unpin from your profile" : "Pin to your profile"}
          </MenuItem>
          <SubMenu
            icon={<SmallReplyIcon />}
            label="Who can reply"
            detail={REPLY_POLICIES.find(({ value }) => value === post.replyPolicy)?.label ?? ""}
          >
            <MenuChoice
              closeOnClick
              value={post.replyPolicy}
              onChange={(next) => setReplyPolicy(post, next, () => toast(NOW_CAN_REPLY[next]))}
              options={REPLY_POLICIES}
            />
          </SubMenu>
        </>
      )}
      <MuteConversation post={post} />
      <MenuSeparator />
      <MenuItem icon={<SmallTrashIcon />} danger onClick={() => askToDelete(post)}>
        Delete
      </MenuItem>
    </>
  );
}

function MuteConversation({ post }: { post: PlainPost }) {
  const muteConversation = useMuteConversation();
  const { muted } = post.mine;
  return (
    <MenuItem
      icon={<BellOffIcon />}
      onClick={() =>
        muteConversation(post, () =>
          toast(
            muted
              ? "You’ll hear about this conversation again"
              : "You won’t hear about this conversation",
          ),
        )
      }
    >
      {muted ? "Unmute conversation" : "Mute conversation"}
    </MenuItem>
  );
}

function OthersItems({ post, folds }: { post: PlainPost; folds: boolean }) {
  const { author } = post;
  // Fetched when the mouse came to the button. Until it is here, nobody is followed or muted.
  const { data: profile } = useQuery(profileQuery(author.handle));
  const hide = useHidePost();
  const mute = useMute();
  const block = useBlock();
  const untag = useUntag();
  const report = useReportPost();
  const { person: me } = useMe();
  const isMuted = useFirst(profile?.relation?.muting);
  const hideReply = useHideReply();
  const { hidReply } = post.mine;
  // A feed leaves out what someone hides. Other lists show it all the same.
  const canHide = folds && post.kind === "post";

  /** Says what happened where the post was, or in a toast when it is still there. */
  const say = (fold: Fold) =>
    folds ? foldPost(post.id, fold) : toast(fold.words, { label: "Undo", onClick: fold.undo });

  const muteAuthor = () => {
    mute(author, true);
    say({ words: `Muted ${author.name}`, undo: () => mute(author, false) });
  };
  const blockAuthor = () =>
    askToBlock(author, () => {
      block(author, true);
      say({ words: `Blocked ${author.name}`, undo: () => block(author, false) });
    });
  const thank = () => {
    if (!canHide) {
      const mutes = { label: `Mute @${author.handle}`, onClick: muteAuthor };
      toast("Thanks for telling us", isMuted ? undefined : mutes);
      return;
    }
    hide(post, true);
    say({
      words: "Thanks for telling us. You won’t see this post again",
      undo: () => hide(post, false),
      more: [
        { label: `Mute @${author.handle}`, onClick: muteAuthor },
        { label: "Block", onClick: blockAuthor },
      ],
    });
  };

  return (
    <>
      {canHide && (
        <MenuItem
          icon={<EyeOffIcon />}
          onClick={() => {
            hide(post, true);
            say({ words: "You won’t see this post again", undo: () => hide(post, false) });
          }}
        >
          Not interested
        </MenuItem>
      )}
      {hidReply !== undefined && (
        <MenuItem
          icon={hidReply ? <EyeIcon /> : <EyeOffIcon />}
          onClick={() => {
            hideReply(post, !hidReply);
            if (hidReply) toast("This reply is back in the conversation");
            else say({ words: "You hid this reply", undo: () => hideReply(post, false) });
          }}
        >
          {hidReply ? "Show reply again" : "Hide reply"}
        </MenuItem>
      )}
      <FollowItem author={author} profile={profile} />
      <MenuItem
        icon={<MuteIcon />}
        onClick={() => {
          if (!isMuted) return muteAuthor();
          mute(author, false);
          toast(`Unmuted ${author.name}`);
        }}
      >
        {isMuted ? "Unmute" : "Mute"} @{author.handle}
      </MenuItem>
      <MuteConversation post={post} />
      <MenuItem icon={<ListsIcon />} onClick={() => listPicker.openWithPayload(author)}>
        Add @{author.handle} to lists
      </MenuItem>
      {post.tagged.some(({ id }) => id === me?.id) && (
        <MenuItem
          icon={<SmallPersonIcon />}
          onClick={() => untag(post, () => toast("You’re no longer tagged"))}
        >
          Remove your tag
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuItem icon={<BlockIcon />} danger onClick={blockAuthor}>
        Block @{author.handle}
      </MenuItem>
      <MenuItem
        icon={<FlagIcon />}
        danger
        onClick={() =>
          askReason({
            about: `this ${post.kind}`,
            send: (reason) => report(post.id, reason, thank),
          })
        }
      >
        Report
      </MenuItem>
    </>
  );
}

function FollowItem({ author, profile }: { author: Person; profile: Profile | undefined }) {
  if (!profile)
    return (
      <MenuItem icon={<FollowIcon />} disabled>
        Follow @{author.handle}
      </MenuItem>
    );
  return <KnownFollowItem profile={profile} />;
}

function KnownFollowItem({ profile }: { profile: Profile }) {
  const person = useFirst(usePendingPerson(profile));
  const follow = useFollow();
  const isFollowing = person.relation?.following;
  return (
    <MenuItem
      icon={isFollowing ? <UnfollowIcon /> : <FollowIcon />}
      onClick={() => {
        follow(person);
        toast(`${isFollowing ? "No longer following" : "Following"} ${person.name}`);
      }}
    >
      {isFollowing ? "Unfollow" : "Follow"} @{person.handle}
    </MenuItem>
  );
}
