import { useQuery } from "@tanstack/react-query";

import { HANDLE_WORDS, handleProblem } from "#/shared/limits.ts";

import { orpc } from "./api.ts";
import { usePaused } from "./use-paused.ts";

const PAUSE_MS = 250;

/**
 * Whether someone could have this handle, while they type it. `current` is the one they have, or
 * empty. Asks the server only about one that makes sense.
 */
export function useHandleCheck(handle: string, current: string) {
  const isTheirs = handle.toLowerCase() === current.toLowerCase();
  const paused = usePaused(handle, PAUSE_MS);
  const hasStopped = paused === handle;
  const wrong = isTheirs || handle === "" ? null : handleProblem(handle);
  const { data } = useQuery({
    ...orpc.me.handle.queryOptions({ input: { handle } }),
    enabled: !isTheirs && handle !== "" && wrong === null && hasStopped,
  });
  const problem = wrong ?? (isTheirs ? null : data?.problem) ?? null;
  return {
    /** What there is to say about it. Too short is no mistake until someone stops there. */
    words: problem && HANDLE_WORDS[problem],
    isWrong: problem !== null && (problem !== "short" || hasStopped),
    isFree: !isTheirs && data !== undefined && problem === null,
    canUse: handle !== "" && problem === null,
  };
}
