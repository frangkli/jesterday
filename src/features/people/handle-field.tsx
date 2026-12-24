import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { orpc } from "#/lib/api.ts";
import { type HandleProblem, handleProblem, LIMITS } from "#/shared/limits.ts";
import { CheckIcon } from "#/ui/icons.tsx";
import { TextField } from "#/ui/text-field.tsx";

const WORDS: Record<HandleProblem | "taken", string> = {
  short: `At least ${LIMITS.handleMin} characters.`,
  long: `At most ${LIMITS.handleMax} characters.`,
  characters: "Only letters, numbers and _.",
  reserved: "This one isn’t available.",
  taken: "Someone else has this one.",
};

/** A pause this long means they are done typing, for now. */
const PAUSE_MS = 250;

function usePaused(text: string) {
  const [paused, setPaused] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(text), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return paused;
}

/** Whether someone could have this handle. Asks the server only about one that makes sense. */
export function useHandleCheck(handle: string, current: string) {
  const isTheirs = handle.toLowerCase() === current.toLowerCase();
  const wrong = isTheirs ? null : handleProblem(handle);
  const paused = usePaused(handle);
  const { data } = useQuery({
    ...orpc.me.handle.queryOptions({ input: { handle: paused } }),
    enabled: !isTheirs && wrong === null && paused === handle,
  });
  const answer = paused === handle ? data : undefined;
  const problem = wrong ?? (isTheirs ? null : answer?.problem) ?? null;
  return { problem, isFree: !isTheirs && problem === null && answer !== undefined };
}

interface HandleFieldProps {
  value: string;
  onChange: (handle: string) => void;
  /** The one they have. Empty for someone new. */
  current: string;
}

export function HandleField({ value, onChange, current }: HandleFieldProps) {
  const { problem, isFree } = useHandleCheck(value, current);
  return (
    <TextField
      label="Handle"
      value={value}
      // People paste them with the @.
      onChange={(text) => onChange(text.trim().replace(/^@/, ""))}
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      // While it is still too short it isn't wrong yet, there is only more to come.
      problem={value !== "" && problem !== null && problem !== "short" && WORDS[problem]}
      note={
        isFree ? (
          <span className="flex items-center gap-1">
            <CheckIcon className="text-ink" /> It’s free.
            {current && ` Links to @${current} will stop working.`}
          </span>
        ) : (
          problem === "short" && WORDS.short
        )
      }
    />
  );
}
