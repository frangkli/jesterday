import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { formatWeekday } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { useMute } from "#/lib/people.ts";
import { useDeletePost, usePending, useRepost, useUnrepost } from "#/lib/posts.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { defaultDue } from "#/shared/schedule.ts";
import { useClock } from "#/state/clock.ts";
import { Confirm } from "#/ui/dialog.tsx";
import {
  LinkIcon,
  MuteIcon,
  SmallCalendarIcon,
  SmallCloseIcon,
  SmallRepostIcon,
  SmallSaveIcon,
  SmallTrashIcon,
} from "#/ui/icons.tsx";
import { MenuItem, MenuSeparator, SharedMenu } from "#/ui/menu.tsx";
import { toast } from "#/ui/toast.ts";

import { type MoreOptions, moreMenu, repostMenu, useToggleSaved } from "./post-actions.tsx";
import { postLink } from "./row.tsx";

/** The menus under every post, once for the whole page. */
export function PostMenus() {
  const [deleting, setDeleting] = useState<PlainPost | null>(null);
  const [asking, setAsking] = useState(false);
  const remove = useDeletePost();
  return (
    <>
      <SharedMenu handle={repostMenu} alignOffset={-8} className="min-w-64">
        {(post) => post && <RepostItems post={post} />}
      </SharedMenu>
      <SharedMenu handle={moreMenu} align="end" alignOffset={-8}>
        {(options) =>
          options && (
            <MoreItems
              {...options}
              onDelete={() => {
                setDeleting(options.post);
                setAsking(true);
              }}
            />
          )
        }
      </SharedMenu>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title={deleting?.kind === "reply" ? "Delete this reply?" : "Delete this post?"}
        body={
          deleting?.kind === "reply"
            ? "It goes from the conversation, with its likes."
            : "People will see that you deleted something, on the day it went out."
        }
        confirm="Delete"
        onConfirm={() => deleting && remove(deleting, () => toast("Deleted"))}
      />
    </>
  );
}

function RepostItems({ post: opened }: { post: PlainPost }) {
  const { mine, ...post } = usePending(opened);
  const clock = useClock();
  const navigate = useNavigate();
  const schedule = useRepost();
  const takeBack = useUnrepost();
  const day = (date: Date) => formatWeekday(date, clock);
  const view = { label: "View", onClick: () => void navigate({ to: "/scheduled" }) };

  if (mine.repost) {
    const { live, dueAt } = mine.repost;
    return (
      <>
        {!live && (
          <>
            <MenuItem
              icon={<SmallCalendarIcon />}
              detail={day(new Date(dueAt))}
              onClick={view.onClick}
            >
              Repost goes out
            </MenuItem>
            <MenuSeparator />
          </>
        )}
        <MenuItem
          icon={<SmallCloseIcon />}
          danger
          onClick={() =>
            takeBack({ ...post, mine }, () => toast(live ? "Repost deleted" : "Repost cancelled"))
          }
        >
          {live ? "Delete your repost" : "Cancel it"}
        </MenuItem>
      </>
    );
  }
  const due = defaultDue(clock.now);
  return (
    <MenuItem
      icon={<SmallRepostIcon />}
      detail={day(due)}
      onClick={() =>
        schedule({ ...post, mine }, due, () => toast(`Repost goes out ${day(due)}`, view))
      }
    >
      Repost
    </MenuItem>
  );
}

function MoreItems({ post: opened, canSave, onDelete }: MoreOptions & { onDelete: () => void }) {
  const post = usePending(opened);
  const { person: me } = useMe();
  const { author } = post;
  const router = useRouter();
  const toggleSaved = useToggleSaved();
  const mute = useMute();
  const isMine = author.id === me?.id;

  const copy = async () => {
    const { href } = router.buildLocation(postLink(post));
    try {
      await navigator.clipboard.writeText(new URL(href, location.origin).href);
      toast("Link copied");
    } catch {
      toast("The link didn’t get copied", undefined, "note");
    }
  };

  return (
    <>
      <MenuItem icon={<LinkIcon />} onClick={() => void copy()}>
        Copy link
      </MenuItem>
      {canSave && (
        <MenuItem
          icon={<SmallSaveIcon filled={post.mine.saved} />}
          onClick={() => toggleSaved(post)}
        >
          {post.mine.saved ? "Remove from saved" : "Save"}
        </MenuItem>
      )}
      {me && <MenuSeparator />}
      {isMine && (
        <MenuItem icon={<SmallTrashIcon />} danger onClick={onDelete}>
          Delete
        </MenuItem>
      )}
      {me && !isMine && (
        <MenuItem
          icon={<MuteIcon />}
          onClick={() =>
            mute(author, true, () =>
              toast(`Muted ${author.name}`, {
                label: "Undo",
                onClick: () => mute(author, false),
              }),
            )
          }
        >
          Mute @{author.handle}
        </MenuItem>
      )}
    </>
  );
}
