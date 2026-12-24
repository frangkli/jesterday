import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { api, orpc } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { meQuery, useMe } from "#/lib/me.ts";
import { explain } from "#/lib/query-client.ts";
import { signOut } from "#/lib/sign-out.ts";
import { useTypedEarly } from "#/lib/typed-early.ts";
import type { Me } from "#/shared/contract.ts";
import { type HandleProblem, handleProblem, LIMITS } from "#/shared/limits.ts";
import { Button, TextButton } from "#/ui/button.tsx";

import { StepTitle } from "./frame.tsx";

/** Typing stops for this long before we ask whether a handle is free. */
const PAUSE_MS = 250;

const PROBLEMS: Record<HandleProblem | "taken", string> = {
  short: `At least ${LIMITS.handleMin} characters.`,
  long: `At most ${LIMITS.handleMax} characters.`,
  characters: "Only letters, numbers and _.",
  reserved: "That one isn’t available.",
  taken: "Someone already has that one.",
};

/** What there is to say about a handle while it is being typed. */
function useHandleCheck(handle: string) {
  const [settled, setSettled] = useState(handle);
  useEffect(() => {
    const timer = setTimeout(setSettled, PAUSE_MS, handle);
    return () => clearTimeout(timer);
  }, [handle]);
  const wrong = handle ? handleProblem(handle) : null;
  const { data } = useQuery({
    ...orpc.me.handle.queryOptions({ input: { handle: settled } }),
    enabled: settled !== "" && handleProblem(settled) === null,
  });
  const answer = settled === handle ? data : undefined;
  const problem = wrong ?? answer?.problem ?? null;
  return {
    /** Too short is only wrong once someone stops there. */
    isWrong: problem !== null && (problem !== "short" || settled === handle),
    words: problem ? PROBLEMS[problem] : answer ? "Nobody has it yet." : "",
    canUse: handle !== "" && problem === null,
  };
}

/** The one thing nobody else can have, so it comes first. It makes the profile. */
export function HandleStep({
  suggestion,
  onDone,
}: {
  suggestion: NonNullable<Me["setup"]>;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const { features } = useMe();
  const note = useId();
  const [handle, setHandle] = useState(suggestion.handle);
  const field = useRef<HTMLInputElement>(null);
  const type = (typed: string) => setHandle(typed.trim().replace(/^@/, ""));
  useTypedEarly(field, type);
  const check = useHandleCheck(handle);
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => api.me.setup({ handle, name: suggestion.name || handle }),
    onSuccess: async () => {
      await client.fetchQuery({ ...meQuery, staleTime: 0 });
      onDone();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (check.canUse) mutate();
  };
  const isWrong = check.isWrong || error !== null;
  return (
    <form onSubmit={submit}>
      <StepTitle title="Choose a handle">
        It’s how people find and mention you. You can change it later.
      </StepTitle>
      <span className="relative block">
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-16 text-ink-3"
        >
          @
        </span>
        <input
          ref={field}
          value={handle}
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          aria-label="Handle"
          aria-describedby={note}
          aria-invalid={isWrong || undefined}
          // What is there was a guess, so typing takes its place.
          onFocus={(event) => event.target.select()}
          onChange={(event) => type(event.target.value)}
          className="field h-11 w-full pr-3.5 pl-8 text-16 text-ink"
        />
      </span>
      <p
        id={note}
        role="status"
        className={cn("mt-2 h-5 text-14", isWrong ? "text-liked" : "text-ink-3")}
      >
        {check.words || (error && explain(error, "That didn’t get saved. Check your connection."))}
      </p>
      <Button
        type="submit"
        variant="solid"
        size={44}
        disabled={!check.canUse || isPending}
        className="mt-4 w-full"
      >
        Continue
      </Button>
      <p className="mt-6 text-14 text-ink-3">
        Not the right account?{" "}
        <TextButton onClick={() => void signOut(features)}>Sign out</TextButton>
      </p>
    </form>
  );
}
