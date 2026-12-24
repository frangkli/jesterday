import { useQuery } from "@tanstack/react-query";

import { local, samplePeopleQuery } from "#/lib/local.ts";
import { Avatar } from "#/ui/avatar.tsx";

/** On a developer's machine: sign in as anyone who came with the sample data. */
export function SamplePeople({ next }: { next: string }) {
  const { data: people = [] } = useQuery(samplePeopleQuery);
  return (
    <section>
      <h2 className="mb-1 text-14 font-strong">Sample people</h2>
      <ul className="-mx-2">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              onClick={() => void local({ action: "sign-in", handle: person.handle }, next)}
              className="flex h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-15 select-none hover:bg-fill"
            >
              <Avatar person={person} size={32} />
              <span className="truncate font-medium">{person.name}</span>
              <span className="truncate text-14 text-ink-3">@{person.handle}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
