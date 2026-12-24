import { Toast } from "@base-ui/react/toast";

const ID = "status";
/** What is said is shown by toaster.tsx, which the page doesn’t wait for. */
export const manager = Toast.createToastManager();

/** One short line about what just happened. A new one takes the place of the last. */
export function toast(
  title: string,
  action?: { label: string; onClick: () => void },
  /** `done` for something that worked, `note` for something to know. */
  type: "done" | "note" = "done",
) {
  manager.add({
    id: ID,
    type,
    title,
    timeout: 5000,
    actionProps: action && {
      children: action.label,
      onClick: () => {
        closeToast();
        action.onClick();
      },
    },
  });
}

export const closeToast = () => manager.close(ID);
