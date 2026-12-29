import { useNavigate } from "@tanstack/react-router";

import { useClock } from "#/lib/clock.ts";
import { formatWeekday } from "#/lib/dates.ts";
import { usePending } from "#/lib/posts.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { defaultDue } from "#/shared/schedule.ts";
import { useCompose } from "#/state/compose.tsx";
import { QuoteIcon, SmallCalendarIcon, SmallCloseIcon, SmallRepostIcon } from "#/ui/icons.tsx";
import { MenuItem, MenuSeparator } from "#/ui/menu.tsx";

import { useAskToUnrepost } from "./deletion.tsx";
import { useFirst } from "./use-first.ts";
import { useRepostOn } from "./use-repost-on.ts";

interface RepostItemsProps {
  post: PlainPost;
  onChooseDay: () => void;
}

/** The menu behind the repost button. */
export function RepostItems({ post: opened, onChooseDay }: RepostItemsProps) {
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
