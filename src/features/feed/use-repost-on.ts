import { useNavigate } from "@tanstack/react-router";

import { formatWeekday } from "#/lib/dates.ts";
import { useRepost } from "#/lib/posts.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { useClock } from "#/state/clock.ts";
import { toast } from "#/ui/toast.ts";

/** Schedules a repost and says when it goes out. */
export function useRepostOn() {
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
