import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { orpc } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";
import { usePaused } from "#/lib/use-paused.ts";
import type { Person } from "#/shared/contract.ts";
import { LIMITS } from "#/shared/limits.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";
import type { DialogHandle } from "#/ui/dialog-handle.ts";
import { CheckIcon } from "#/ui/icons.tsx";
import { SearchInput } from "#/ui/search-input.tsx";
import { DialogButtons, SharedDialog } from "#/ui/shared-dialog.tsx";

interface TagDialogProps {
  handle: DialogHandle<true>;
  tagged: Person[];
  onChange: (tagged: Person[]) => void;
}

/** Who is in the photos. They are told when the post goes out. */
export const TagDialog = ({ handle, ...picker }: TagDialogProps) => (
  <SharedDialog handle={handle} title="Who is in it?">
    {(_, close) => (
      <>
        <PeoplePicker {...picker} />
        <DialogButtons>
          <Button variant="solid" onClick={close}>
            Done
          </Button>
        </DialogButtons>
      </>
    )}
  </SharedDialog>
);

function PeoplePicker({ tagged, onChange }: Omit<TagDialogProps, "handle">) {
  const { person: me } = useMe();
  const [typed, setTyped] = useState("");
  const q = usePaused(typed.trim());
  const { data: found = [], isPending } = useQuery({
    ...orpc.people.find.queryOptions({ input: { q } }),
    placeholderData: keepPreviousData,
  });
  const chosen = new Set(tagged.map(({ id }) => id));
  const isFull = tagged.length >= LIMITS.taggedPeople;
  // Without words, the ones you chose come first, and then people you know.
  const others = found.filter(({ id }) => id !== me?.id && (q || !chosen.has(id)));
  const people = q ? others : [...tagged, ...others];
  const toggle = (person: Person) => {
    if (chosen.has(person.id)) onChange(tagged.filter(({ id }) => id !== person.id));
    else if (!isFull) onChange([...tagged, person]);
  };
  return (
    <>
      <div className="shrink-0 px-5 pb-2 max-tablet:px-4">
        <SearchInput
          value={typed}
          onChange={setTyped}
          placeholder="Search by name or handle"
          aria-label="Search people"
        />
      </div>
      <ul
        aria-label="People"
        className="h-[min(--spacing(80),50dvh)] grow overflow-y-auto overscroll-contain px-2.5 pb-2 max-tablet:px-1.5"
      >
        {people.map((person) => {
          const isChosen = chosen.has(person.id);
          return (
            <li key={person.id}>
              <button
                type="button"
                aria-pressed={isChosen}
                disabled={isFull && !isChosen}
                onClick={() => toggle(person)}
                className="flex h-13 w-full items-center gap-3 rounded-lg px-2.5 text-left hover-fade enabled:hover:bg-fill disabled:opacity-45"
              >
                <Avatar person={person} size={32} />
                <span className="min-w-0 grow leading-tight">
                  <span className="block truncate text-14 font-medium">{person.name}</span>
                  <span className="block truncate text-13 text-ink-3">@{person.handle}</span>
                </span>
                <CheckIcon
                  className={cn(
                    "mr-1 shrink-0 transition-opacity duration-140",
                    !isChosen && "opacity-0",
                  )}
                />
              </button>
            </li>
          );
        })}
        {people.length === 0 && !isPending && (
          <li className="px-6 py-14 text-center text-14 text-ink-2">
            {q ? `Nobody called “${q}”. Try their handle.` : "Look for someone by name or handle."}
          </li>
        )}
      </ul>
      <p className="shrink-0 px-5 pt-1 pb-3 text-13 text-ink-3 max-tablet:px-4">
        {isFull
          ? `That’s everyone who fits. ${LIMITS.taggedPeople} is the most.`
          : "They find out when the post goes out, not before."}
      </p>
    </>
  );
}
