import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";

import { samplePeopleQuery, signInAs } from "#/lib/local.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";
import { PlusIcon } from "#/ui/icons.tsx";

/** The first ones have something to show on every page. */
const SHOWN = 5;

/** On a developer's machine: sign in as anyone who came with the sample data, or as someone new. */
export function SamplePeople({ next }: { next: string }) {
  const { data: people, isError } = useQuery(samplePeopleQuery);
  const [showsAll, setShowsAll] = useState(false);
  if (isError) return <p className="text-14 text-ink-2">The sample people didn’t load.</p>;
  const shown = showsAll ? people : people?.slice(0, SHOWN);
  return (
    <section>
      <h2 className="text-14 font-strong">Sample people</h2>
      <p className="mb-2 text-14 text-ink-3">Only on this machine, for trying things out.</p>
      <ul className="-mx-2">
        {shown?.map((person) => (
          <li key={person.id}>
            <Row onClick={() => void signInAs(person, next)}>
              <Avatar person={person} size={32} />
              <span className="truncate font-medium">{person.name}</span>
              <span className="truncate text-14 text-ink-3">@{person.handle}</span>
            </Row>
          </li>
        )) ??
          Array.from({ length: SHOWN }, (_, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Identical placeholders.
            <li key={index} className="flex h-12 items-center gap-3 px-2">
              <span className="skeleton size-8 rounded-full" />
              <span className="skeleton h-2.5 w-36 rounded-full" />
            </li>
          ))}
        <li>
          <Row onClick={() => void signInAs("newcomer", next)}>
            <span className="flex size-8 items-center justify-center rounded-full bg-share text-ink-2">
              <PlusIcon className="size-4.5" />
            </span>
            <span className="font-medium">Someone new</span>
          </Row>
        </li>
      </ul>
      {people && !showsAll && people.length > SHOWN && (
        <Button size={32} variant="quiet" className="mt-1 -ml-3" onClick={() => setShowsAll(true)}>
          Show all {people.length}
        </Button>
      )}
    </section>
  );
}

const Row = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    className="press flex h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-15 select-none hover:bg-fill active:scale-100!"
  >
    {children}
  </button>
);
