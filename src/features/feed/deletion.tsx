import type { ReactNode } from "react";

import { formatDay } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { useDeletePost, useUnrepost } from "#/lib/posts.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { dayPhrase, deletionText } from "#/shared/deletion.ts";
import { useClock } from "#/state/clock.ts";
import { ask } from "#/ui/ask.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { toast } from "#/ui/toast.ts";

interface TraceProps {
  what: "post" | "repost";
  dueAt: string;
  isOut: boolean;
  children?: ReactNode;
}

/** What a deletion leaves behind: when people will see it, and the words they will read. */
function Trace({ what, dueAt, isOut, children }: TraceProps) {
  const { person: me } = useMe();
  const clock = useClock();
  const due = new Date(dueAt);
  // They read it on that day, when it is "today".
  const day = isOut ? dayPhrase(due, clock.now, clock.timeZone) : "today";
  return (
    <>
      {children}
      {isOut
        ? "People will see this in its place:"
        : `On ${formatDay(due, clock)} people will see:`}
      {me && (
        <span className="mt-3 flex items-center gap-2.5 rounded-[10px] bg-track px-3 py-2.5 text-ink-3">
          <Avatar person={me} size={24} className="opacity-70" />
          <span className="min-w-0 wrap-anywhere">
            <span className="font-medium text-ink-2">{me.name}</span>{" "}
            {deletionText({ what, count: 1, wasLive: isOut }, day)}
          </span>
        </span>
      )}
    </>
  );
}

/** Deletes a post or a reply of yours, once you have seen what it leaves behind. */
export function useAskToDelete() {
  const remove = useDeletePost();
  return (post: PlainPost) => {
    const { kind, dueAt, publishedAt } = post;
    const isReply = kind === "reply";
    ask({
      title: isReply ? "Delete this reply?" : "Delete this post?",
      body: isReply ? (
        "You can’t undo this. It goes from the conversation, and the answers to it stay."
      ) : (
        <Trace what="post" dueAt={dueAt} isOut={publishedAt !== null}>
          You can’t undo this.{" "}
        </Trace>
      ),
      confirm: "Delete",
      onConfirm: () => remove(post, () => toast("Deleted")),
    });
  };
}

/** The same for a repost of yours, waiting or out. */
export function useAskToUnrepost() {
  const takeBack = useUnrepost();
  return (post: PlainPost) => {
    const { repost } = post.mine;
    if (!repost) return;
    const { live, dueAt } = repost;
    ask({
      title: live ? "Delete your repost?" : "Cancel your repost?",
      body: <Trace what="repost" dueAt={dueAt} isOut={live} />,
      confirm: live ? "Delete repost" : "Cancel repost",
      onConfirm: () => takeBack(post, () => toast(live ? "Repost deleted" : "Repost cancelled")),
    });
  };
}
