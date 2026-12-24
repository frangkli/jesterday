import { useNavigate } from "@tanstack/react-router";

import { formatTime, formatWeekday } from "#/lib/dates.ts";
import { explain } from "#/lib/query-client.ts";
import { AlreadyPosted, useSchedule } from "#/lib/scheduled.ts";
import { newId } from "#/shared/id.ts";
import { useClock } from "#/state/clock.ts";
import { useCompose } from "#/state/compose.tsx";
import { bringBack, type Draft, dueOf, forgetDraft, openDraft, sendOff } from "#/state/draft.ts";
import { toast } from "#/ui/toast.ts";

/** Schedules what is being written, and says when it goes out. Returns that moment. */
export function usePost() {
  const navigate = useNavigate();
  const compose = useCompose();
  const schedule = useSchedule();
  const { timeZone } = useClock();

  const onError = (draft: Draft, error: Error) => {
    // Under its name there is a post now, so what was changed since needs one of its own.
    const isTaken = error instanceof AlreadyPosted;
    const back: Draft = isTaken ? { ...draft, id: newId(), account: null } : draft;
    if (isTaken) forgetDraft(draft.id);
    bringBack(back);
    const words = isTaken
      ? error.message
      : explain(error, "Your post didn’t get scheduled. Check your connection.");
    const open = () => {
      openDraft(back);
      compose.open();
    };
    toast(words, { label: "Open", onClick: open }, "note");
  };

  return () => {
    const draft = sendOff();
    const clock = { now: new Date(), timeZone };
    const due = dueOf(draft, clock);
    schedule(draft, due, {
      onDone: () => forgetDraft(draft.id),
      onError: (error) => onError(draft, error),
    });
    toast(`Goes out ${formatWeekday(due, clock)} at ${formatTime(due, clock)}`, {
      label: "View",
      onClick: () => void navigate({ to: "/scheduled" }),
    });
    return due;
  };
}
