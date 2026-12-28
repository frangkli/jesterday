import { useNavigate } from "@tanstack/react-router";

import { useClock } from "#/lib/clock.ts";
import { formatWeekday } from "#/lib/dates.ts";
import { useRepost } from "#/lib/posts.ts";
import { toastWait } from "#/lib/toast.ts";
import type { PlainPost } from "#/shared/contract.ts";

/** Schedules a repost and says when it goes out. */
export function useRepostOn() {
  const { timeZone } = useClock();
  const navigate = useNavigate();
  const repost = useRepost();
  return (post: PlainPost, due: Date) =>
    repost(post, due, () => {
      const clock = { now: new Date(), timeZone };
      toastWait(
        `Repost goes out ${formatWeekday(due, clock)}`,
        {
          words: `Repost of ${post.author.name}`,
          writtenAt: clock.now,
          dueAt: due,
          isOver: false,
          clock,
        },
        { label: "View", onClick: () => void navigate({ to: "/scheduled" }) },
      );
    });
}
