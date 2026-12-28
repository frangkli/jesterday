import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useRef, useState } from "react";

import { api } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { useHandleCheck } from "#/lib/handle-check.ts";
import { meQuery, useMe } from "#/lib/me.ts";
import { explain } from "#/lib/query-client.ts";
import { useTypedEarly } from "#/lib/typed-early.ts";
import type { Me } from "#/shared/contract.ts";
import { signOut } from "#/state/sign-out.ts";
import { Button, TextButton } from "#/ui/button.tsx";

import { StepTitle } from "./frame.tsx";

/** The one thing nobody else can have, so it comes first. It makes the profile. */
export function HandleStep({
  suggestion,
  onDone,
}: {
  suggestion: NonNullable<Me["setup"]>;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const me = useMe();
  const note = useId();
  const [handle, setHandle] = useState(suggestion.handle);
  const field = useRef<HTMLInputElement>(null);
  const type = (typed: string) => setHandle(typed.trim().replace(/^@/, ""));
  useTypedEarly(field, type);
  const check = useHandleCheck(handle, "");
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
        {check.words ??
          (check.isFree
            ? "Nobody has it yet."
            : error && explain(error, "That didn’t get saved. Check your connection."))}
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
        Not the right account? <TextButton onClick={() => void signOut(me)}>Sign out</TextButton>
      </p>
    </form>
  );
}
