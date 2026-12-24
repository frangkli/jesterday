import { useState } from "react";

import type { ReportReason } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { DialogBody, DialogButtons, SharedDialog } from "#/ui/shared-dialog.tsx";

import { type Report, reportDialog } from "./ask-reason.ts";

const REASONS: Record<ReportReason, string> = {
  spam: "Spam or a scam",
  impersonation: "Pretending to be someone else",
  abuse: "Insults or threats",
  hate: "Hate against a group of people",
  violence: "Violence",
  sexual: "Sexual content",
  "self-harm": "Suicide or self-harm",
  other: "Something else",
};

/** One for the whole page, for people and for posts. */
export const ReportDialog = () => (
  <SharedDialog handle={reportDialog} title="Report">
    {(report, close) => <Reasons {...report} onDone={close} />}
  </SharedDialog>
);

function Reasons({ about, send, onDone }: Report & { onDone: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  return (
    <>
      <DialogBody>
        <fieldset>
          <legend className="mb-1.5 text-14 text-ink-2">
            What’s wrong with {about}? They won’t hear that it was you.
          </legend>
          {Object.entries(REASONS).map(([value, label]) => (
            <label key={value} className="flex h-10 items-center gap-3 text-15 max-tablet:h-11">
              <input
                type="radio"
                name="reason"
                checked={reason === value}
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its own keys.
                onChange={() => setReason(value as ReportReason)}
                className="size-4 accent-ink"
              />
              {label}
            </label>
          ))}
        </fieldset>
      </DialogBody>
      <DialogButtons>
        <Button
          variant="solid"
          disabled={reason === null}
          onClick={() => {
            if (reason) send(reason);
            onDone();
          }}
        >
          Send report
        </Button>
      </DialogButtons>
    </>
  );
}
