import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { Pages } from "#/features/feed/feed.tsx";
import { api, orpc } from "#/lib/api.ts";
import { useListChanges, useListsWith } from "#/lib/lists.ts";
import { useMe } from "#/lib/me.ts";
import { plural } from "#/lib/plural.ts";
import type { Person } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { LIMITS } from "#/shared/limits.ts";
import { isBlank } from "#/shared/text.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { Button } from "#/ui/button.tsx";
import { LockIcon } from "#/ui/icons.tsx";
import { DialogBody } from "#/ui/shared-dialog.tsx";

/** Your own lists, checked where someone is in them. A press is all it takes. */
export const ListPicker = ({ person }: { person: Person }) => (
  <DialogBody>
    <AutoHeight className="-mx-2">
      <Pages
        name={person.id}
        failed="Your lists didn’t load"
        skeleton={<span className="skeleton mx-2 my-4 block h-2.5 w-40 rounded-full" />}
      >
        <Choices person={person} />
      </Pages>
    </AutoHeight>
    <NewList person={person} />
  </DialogBody>
);

function Choices({ person }: { person: Person }) {
  const { person: me } = useMe();
  const lists = useListsWith(person.id).filter(({ owner }) => owner.id === me?.id);
  const { setMember } = useListChanges();
  if (lists.length === 0)
    return (
      <p className="px-2 pb-4 text-14 text-ink-2">
        You have no lists of your own yet. Name one below.
      </p>
    );
  return (
    <ul className="pb-3">
      {lists.map((list) => (
        <li key={list.id}>
          <label className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-15 select-none hover:bg-fill">
            <input
              type="checkbox"
              checked={list.has ?? false}
              onChange={() => setMember(list, person, !list.has)}
              className="size-4.5 shrink-0 accent-ink"
            />
            <span className="flex min-w-0 grow items-center gap-1.5">
              <span className="truncate">{list.name}</span>
              {list.private && (
                <LockIcon role="img" aria-label="Private" className="shrink-0 text-ink-3" />
              )}
            </span>
            <span className="shrink-0 text-13 text-ink-3 tabular-nums">
              {plural(list.members, "person", "people")}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Makes a list with this person in it, without leaving. */
function NewList({ person }: { person: Person }) {
  const client = useQueryClient();
  // Added again as it is, because no answer came, it is still one list.
  const [{ id, name }, setList] = useState(() => ({ id: newId(), name: "" }));
  const setName = (next: string) => setList({ id: newId(), name: next });
  const { mutate, isPending } = useMutation({
    mutationFn: async () => {
      await api.lists.create({ id, name, description: "", private: false });
      await api.lists.setMember({ id, personId: person.id, on: true });
    },
    onSuccess: async () => {
      setName("");
      await client.invalidateQueries({ queryKey: orpc.lists.all.key() });
    },
    meta: { failed: "The list didn’t get made." },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate();
  };
  return (
    <form onSubmit={submit} className="flex gap-2 border-t border-line pt-3">
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="New list"
        aria-label="Name of a new list"
        maxLength={LIMITS.listName}
        autoComplete="off"
        className="field h-9 min-w-0 grow px-3 text-14 text-ink touch:h-11 touch:text-16"
      />
      <Button type="submit" disabled={isPending || isBlank(name)} className="touch:h-11">
        Add
      </Button>
    </form>
  );
}
