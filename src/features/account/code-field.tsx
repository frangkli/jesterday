import { OTPField } from "@base-ui/react/otp-field";
import { useId, useState } from "react";

const LENGTH = 6;

interface CodeFieldProps {
  onComplete: (code: string) => void;
  /** Says what was wrong with the last one. The field is empty again by then. */
  isWrong: boolean;
  isBusy: boolean;
  describedBy: string;
}

/** Six boxes for the code from an email. Typing, pasting and what a phone fills in all work. */
export function CodeField({ onComplete, isWrong, isBusy, describedBy }: CodeFieldProps) {
  const id = useId();
  const [code, setCode] = useState("");
  const [wasBusy, setWasBusy] = useState(isBusy);
  if (wasBusy !== isBusy) {
    setWasBusy(isBusy);
    if (!isBusy) setCode("");
  }
  return (
    <OTPField.Root
      id={id}
      length={LENGTH}
      value={code}
      onValueChange={(value) => setCode(value)}
      onValueComplete={onComplete}
      readOnly={isBusy}
      aria-describedby={describedBy}
      className="flex gap-2"
    >
      <label htmlFor={id} className="sr-only">
        The code from the email
      </label>
      {Array.from({ length: LENGTH }, (_, index) => (
        <OTPField.Input
          // oxlint-disable-next-line react/no-array-index-key -- They never change places.
          key={index}
          autoFocus={index === 0}
          aria-label={index === 0 ? undefined : `Digit ${index + 1} of ${LENGTH}`}
          aria-invalid={isWrong || undefined}
          className="field h-14 w-0 min-w-0 grow text-center text-22 font-medium transition-[box-shadow,opacity]! read-only:opacity-60"
        />
      ))}
    </OTPField.Root>
  );
}
