import { useNavigate } from "@tanstack/react-router";

import { plainWords } from "#/features/feed/words.ts";
import { useClock } from "#/lib/clock.ts";
import { formatTime, formatWeekday } from "#/lib/dates.ts";
import { explain } from "#/lib/query-client.ts";
import { toast, toastWait } from "#/lib/toast.ts";
import { newId } from "#/shared/id.ts";
import { useCompose } from "#/state/compose.tsx";
import {
  bringBack,
  type Draft,
  dueOf,
  forgetDraft,
  isEmptyPart,
  openDraft,
  sendOff,
} from "#/state/draft.ts";
import { AlreadyPosted, useSchedule } from "#/state/scheduled.ts";

/** Schedules what is being written, and says when it goes out once that is certain. Returns the moment. */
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
    const first = draft.parts.find((part) => !isEmptyPart(part));
    const words =
      first &&
      plainWords(
        first.text,
        first.media.map(({ shown }) => shown),
      );
    const onDone = () => {
      forgetDraft(draft.id);
      toastWait(
        `Goes out ${formatWeekday(due, clock)} at ${formatTime(due, clock)}`,
        { words: words || "Your post", writtenAt: clock.now, dueAt: due, isOver: false, clock },
        { label: "View", onClick: () => void navigate({ to: "/scheduled" }) },
      );
    };
    schedule(draft, due, { onDone, onError: (error) => onError(draft, error) });
    return due;
  };
}
