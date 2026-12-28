import { Toast } from "@base-ui/react/toast";

import type { Clock } from "#/lib/dates.ts";

const ID = "status";
/** What is said is shown by toaster.tsx, which the page doesn’t wait for. */
export const manager = Toast.createToastManager<{ wait?: Wait }>();

/** Something that starts to wait, or that has arrived. It is shown as a line between the two days. */
export interface Wait {
  words: string;
  writtenAt: Date;
  dueAt: Date;
  isOver: boolean;
  /** When this happened, and where. */
  clock: Clock;
}

interface Action {
  label: string;
  onClick: () => void;
}

function show(title: string, action?: Action, more?: { type?: string; data?: { wait: Wait } }) {
  manager.add({
    id: ID,
    title,
    timeout: more?.data ? 7000 : 5000,
    actionProps: action && {
      children: action.label,
      onClick: () => {
        closeToast();
        action.onClick();
      },
    },
    data: {},
    ...more,
  });
}

/** One short line about what just happened. A new one takes the place of the last. */
export const toast = (
  title: string,
  action?: Action,
  /** `done` for something that worked, `note` for something to know. */
  type: "done" | "note" = "done",
) => show(title, action, { type });

/** The two moments this site is about: your words are on their way, and people can read them. */
export const toastWait = (title: string, wait: Wait, action: Action) =>
  show(title, action, { data: { wait } });

export const closeToast = () => manager.close(ID);
