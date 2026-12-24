import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { api } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { meQuery } from "#/lib/me.ts";
import { explain } from "#/lib/query-client.ts";
import { useTypedEarly } from "#/lib/typed-early.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { LIMITS } from "#/shared/limits.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";

import { uploadAvatar } from "./avatar-upload.ts";
import { StepTitle } from "./frame.tsx";

/** A photo that was just chosen, shown while it is on its way. Null takes the photo away. */
type Chosen = { url: string; file: File; id: Promise<string> } | null;

/** A photo that can't be read, or that didn't get through. */
const explainUpload = (error: Error) =>
  error instanceof DOMException
    ? "That photo can’t be used. Try another one."
    : explain(error, "The photo didn’t get through. Check your connection.");

/** The name and photo people see. Both may already be there, from X. */
export function ProfileStep({ person, onDone }: { person: PersonCard; onDone: () => void }) {
  const client = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  // Without a name to go by, the profile was made with the handle.
  const [name, setName] = useState(person.name === person.handle ? "" : person.name);
  const nameField = useRef<HTMLInputElement>(null);
  useTypedEarly(nameField, setName);
  const [chosen, setChosen] = useState<Chosen>();
  const upload = useMutation({ mutationFn: uploadAvatar });
  const send = (file: File) => {
    const id = upload.mutateAsync(file);
    // It is asked for later, and said below until then.
    id.catch(() => {});
    return id;
  };
  const save = useMutation({
    mutationFn: async () => {
      const avatarId = chosen && (await (upload.isError ? send(chosen.file) : chosen.id));
      await api.me.update({ name: name.trim() || person.name, avatarId });
      await client.fetchQuery({ ...meQuery, staleTime: 0 });
    },
    onSuccess: onDone,
  });
  const url = chosen?.url;
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  const choose = (file: File | undefined) => {
    if (!file) return;
    save.reset();
    // It starts at once, so there is less to wait for at the end.
    setChosen({ url: URL.createObjectURL(file), file, id: send(file) });
  };
  const avatar = chosen === undefined ? person.avatar : (chosen?.url ?? null);
  const problem =
    (upload.error && explainUpload(upload.error)) ??
    (save.error && explain(save.error, "That didn’t get saved. Check your connection."));
  return (
    <form onSubmit={submit}>
      <StepTitle title="Your name and photo">So people know it’s you.</StepTitle>
      <div className="flex items-center gap-5">
        <Avatar
          person={{ name: name || person.handle, avatar }}
          size={80}
          className={cn("transition-opacity duration-140", upload.isPending && "opacity-60")}
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => picker.current?.click()}>
            {avatar ? "Change photo" : "Choose a photo"}
          </Button>
          {avatar && (
            <Button
              variant="quiet"
              onClick={() => {
                setChosen(null);
                upload.reset();
              }}
            >
              Remove
            </Button>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            choose(event.target.files?.[0]);
            // The same photo again is a choice too.
            event.target.value = "";
          }}
        />
      </div>
      <label className="mt-6 block text-13 text-ink-2">
        Name
        <input
          ref={nameField}
          value={name}
          dir="auto"
          autoComplete="name"
          enterKeyHint="next"
          maxLength={LIMITS.name}
          placeholder={person.handle}
          onChange={(event) => setName(event.target.value)}
          className="field mt-1.5 h-11 w-full px-3.5 text-16 text-ink"
        />
      </label>
      <p role="alert" className="mt-2 min-h-5 text-14 text-liked">
        {problem}
      </p>
      <Button
        type="submit"
        variant="solid"
        size={44}
        disabled={save.isPending}
        className="mt-4 w-full"
      >
        {save.isPending && upload.isPending ? "Uploading the photo…" : "Continue"}
      </Button>
      <Button variant="quiet" size={44} onClick={onDone} className="mt-1 w-full">
        Skip
      </Button>
    </form>
  );
}
