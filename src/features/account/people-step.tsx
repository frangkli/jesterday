import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { FollowButton } from "#/features/people/follow-button.tsx";
import { PeopleSkeleton } from "#/features/people/people-skeleton.tsx";
import { useMe } from "#/lib/me.ts";
import { suggestedQuery } from "#/lib/queries.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";

import { StepTitle } from "./frame.tsx";

const SHOWN = 6;

export function PeopleStep({ onDone }: { onDone: () => void }) {
  const { person } = useMe();
  return (
    <>
      <StepTitle title="Follow a few people">
        What they wrote a month ago shows up on your home page today.
      </StepTitle>
      <div className="-mx-1 min-h-90 px-1">
        <Suspense fallback={<PeopleSkeleton count={SHOWN} />}>
          <Suggested />
        </Suspense>
      </div>
      {person?.following ? (
        <Button variant="solid" size={44} onClick={onDone} className="mt-4 w-full">
          Done
        </Button>
      ) : (
        <Button size={44} onClick={onDone} className="mt-4 w-full">
          Skip
        </Button>
      )}
    </>
  );
}

function Suggested() {
  const { data: people } = useSuspenseQuery(suggestedQuery);
  if (people.length === 0)
    return (
      <p className="text-15 text-ink-2">
        There’s nobody to suggest yet. You’re one of the first people here.
      </p>
    );
  return (
    <ul>
      {people.slice(0, SHOWN).map((person) => (
        <li key={person.id} className="flex items-center gap-3 py-2.5">
          <Avatar person={person} size={40} />
          <span className="min-w-0 grow">
            <span className="block truncate text-15 font-medium">{person.name}</span>
            <span className="block truncate text-14 text-ink-3">
              {person.bio || `@${person.handle}`}
            </span>
          </span>
          <FollowButton person={person} />
        </li>
      ))}
    </ul>
  );
}
