import type { ReportReason } from "#/shared/contract.ts";
import { createDialog } from "#/ui/dialog-handle.ts";

export interface Report {
  /** What it is about, as in "What’s wrong with this post?" */
  about: string;
  send: (reason: ReportReason) => void;
}

/** The dialog itself is in report-dialog.tsx, which the page doesn’t wait for. */
export const reportDialog = createDialog<Report>();

/** Asks what is wrong with someone or something, and sends the answer. */
export const askReason = (report: Report) => reportDialog.openWithPayload(report);
