import { AlertDialog } from "@base-ui/react/alert-dialog";
import type { ReactNode } from "react";

/** Something to agree to before it happens. */
export interface Question {
  title: ReactNode;
  body: ReactNode;
  /** What the button does, such as "Delete". */
  confirm: string;
  onConfirm: () => void;
}

/** The dialog itself is in dialog.tsx, which the page doesn’t wait for. */
export const question = AlertDialog.createHandle<Question>();

/** Asks before doing something that can't be undone. */
export const ask = (wanted: Question) => question.openWithPayload(wanted);
