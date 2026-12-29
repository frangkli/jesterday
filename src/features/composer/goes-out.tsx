import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDayShort, formatTime } from "#/lib/dates.ts";
import { isSameDay } from "#/lib/days.ts";
import { type Draft, updateDraft } from "#/state/draft.ts";

import { ReplyPolicyMenu } from "./reply-policy.tsx";

/** What Post will do, in a sentence: when it goes out, who can reply, and that it can't be changed. */
export function GoesOut({ draft, due }: { draft: Draft; due: Date }) {
  const clock = useClock();
  // It takes a while to finish some drafts.
  const isLate = draft.dueAt !== null && !isSameDay(new Date(draft.dueAt), due);
  return (
    <p className="text-13 text-pretty text-ink-3">
      <span className={cn(isLate && "text-ink")}>
        {isLate ? "The day you chose is too close now, so it goes" : "Goes"} out{" "}
        {formatDayShort(due, clock)} at {formatTime(due, clock)}.
      </span>{" "}
      <ReplyPolicyMenu
        value={draft.replyPolicy}
        onChange={(replyPolicy) => updateDraft({ replyPolicy })}
      />{" "}
      You can’t edit it later, and people will see if you delete it.
    </p>
  );
}
