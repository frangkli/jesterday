import { useHandleCheck } from "#/lib/handle-check.ts";
import { CheckIcon } from "#/ui/icons.tsx";
import { TextField } from "#/ui/text-field.tsx";

interface HandleFieldProps {
  value: string;
  onChange: (handle: string) => void;
  /** The one they have. */
  current: string;
}

export function HandleField({ value, onChange, current }: HandleFieldProps) {
  const { words, isWrong, isFree } = useHandleCheck(value, current);
  return (
    <TextField
      label="Handle"
      value={value}
      // People paste them with the @.
      onChange={(text) => onChange(text.trim().replace(/^@/, ""))}
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      problem={isWrong && words}
      note={
        isFree ? (
          <span className="flex items-center gap-1">
            <CheckIcon className="text-ink" /> Nobody has it yet.
            {current && ` Links to @${current} will stop working.`}
          </span>
        ) : (
          words
        )
      }
    />
  );
}
