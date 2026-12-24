import { useState } from "react";

import type { ReportReason } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { DialogBody, DialogButtons } from "#/ui/shared-dialog.tsx";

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

interface ReportFormProps {
  /** Whom or what it is about. */
  about: string;
  onReport: (reason: ReportReason) => void;
}

export function ReportForm({ about, onReport }: ReportFormProps) {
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
          onClick={() => reason && onReport(reason)}
        >
          Send report
        </Button>
      </DialogButtons>
    </>
  );
}
