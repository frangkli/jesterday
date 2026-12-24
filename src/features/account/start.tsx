import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";

import { api } from "#/lib/api.ts";
import { meQuery } from "#/lib/me.ts";
import { explain } from "#/lib/query-client.ts";
import type { Me } from "#/shared/contract.ts";
import { LIMITS } from "#/shared/limits.ts";
import { Button } from "#/ui/button.tsx";
import { Wordmark } from "#/ui/logo.tsx";

/** The first thing after signing in: what people will call you here. */
export function Start({ suggestion }: { suggestion: NonNullable<Me["setup"]> }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(suggestion.name);
  const [handle, setHandle] = useState(suggestion.handle);
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => api.me.setup({ name, handle }),
    onSuccess: async () => {
      await client.fetchQuery({ ...meQuery, staleTime: 0 });
      await navigate({ to: "/", replace: true });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate();
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-88 flex-col px-6 py-16">
      <Wordmark className="h-[23px] w-auto self-start" />
      <h1 className="mt-10 text-22 font-strong">Your profile</h1>
      <p className="mt-1 text-15 text-ink-2">You can change both later.</p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-13 text-ink-2">
          Name
          <input
            value={name}
            required
            maxLength={LIMITS.name}
            autoComplete="name"
            onChange={(event) => setName(event.target.value)}
            className="field h-9 px-3 text-14 text-ink max-tablet:h-11 max-tablet:text-16"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-13 text-ink-2">
          Handle
          <input
            value={handle}
            required
            minLength={LIMITS.handleMin}
            maxLength={LIMITS.handleMax}
            pattern="\w+"
            title="Letters, numbers and _"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            onChange={(event) => setHandle(event.target.value)}
            className="field h-9 px-3 text-14 text-ink max-tablet:h-11 max-tablet:text-16"
          />
        </label>
        {error && (
          <p role="alert" className="text-14 text-liked">
            {explain(error, "That didn’t get saved. Check your connection.")}
          </p>
        )}
        <Button type="submit" variant="solid" size={44} disabled={isPending} className="mt-2">
          Continue
        </Button>
      </form>
    </main>
  );
}
