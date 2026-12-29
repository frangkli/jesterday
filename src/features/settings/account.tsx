import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { api } from "#/lib/api.ts";
import { useMe } from "#/lib/me.ts";
import { explain } from "#/lib/query-client.ts";
import { signOut } from "#/state/sign-out.ts";
import { Button } from "#/ui/button.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";
import { TextField } from "#/ui/text-field.tsx";

import { Section } from "./section.tsx";

const KEPT = [
  "What is in your profile, and everything you write, with the posts that are still waiting.",
  "Whom you follow, mute and block, your lists and the ones you left, and what you like, save and vote for.",
  "How often a post was seen, but not who saw it.",
  "On this device only: your recent searches, how you like the colours, and your time zone.",
];

export function Account() {
  return (
    <>
      <TitleHeader title="Account" back />
      <div className="text-pretty text-ink-2">
        <Section title="What we keep">
          <ul className="list-disc space-y-1.5 pl-4.5 marker:text-ink-3">
            {KEPT.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-3">
            When you delete a post, its words and photos are gone at once. All that stays is the
            note on the day it was due.
          </p>
        </Section>
        <Section title="Delete your account">
          <Delete />
        </Section>
      </div>
    </>
  );
}

function Delete() {
  const me = useMe();
  const { person } = me;
  const [typed, setTyped] = useState("");
  /** The account is gone, and signing out didn't work. */
  const [isLeft, setLeft] = useState(false);
  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: () => api.me.remove({ handle: typed }),
    onSuccess: async () => setLeft(!(await signOut(me))),
  });
  if (!person) return null;
  if (isLeft)
    return (
      <>
        <p>Your account is deleted. All that’s left is to sign out on this device.</p>
        <Button onClick={() => void signOut(me)} className="mt-3 touch:h-11">
          Sign out
        </Button>
      </>
    );
  const isSure = typed.trim().replace(/^@/, "").toLowerCase() === person.handle.toLowerCase();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isSure) mutate();
  };
  return (
    <form onSubmit={submit}>
      <p>
        Everything goes, for good and right away: your profile, your posts, the ones that are still
        waiting, your replies, likes and lists. Nobody can bring it back.
      </p>
      <TextField
        label={`Type ${person.handle} if you’re sure`}
        value={typed}
        onChange={setTyped}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        problem={error && explain(error, "Your account is still there.")}
        className="mt-4 max-w-80"
      />
      <Button
        type="submit"
        variant={isSure ? "danger" : "outline"}
        disabled={!isSure || isPending || isSuccess}
        className="mt-3 touch:h-11"
      >
        {isPending || isSuccess ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
