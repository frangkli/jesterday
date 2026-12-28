import { PreviewCard } from "@base-ui/react/preview-card";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { CSSProperties, ReactElement } from "react";

import { cn } from "#/lib/cn.ts";
import { profileQuery } from "#/lib/queries.ts";
import type { Person } from "#/shared/contract.ts";
import { Avatar } from "#/ui/avatar.tsx";

export const personCard = PreviewCard.createHandle<Person>();

/** Pressing the name has already answered who it is, so the card stays away until you come back. */
let pressed = false;
export const isPressed = () => pressed;

/** Shows who someone is when a mouse rests on it. The card itself is in hover-card.tsx. */
function WithCard({ person, children }: { person: Person; children: ReactElement }) {
  const client = useQueryClient();
  return (
    <PreviewCard.Trigger
      handle={personCard}
      payload={person}
      delay={450}
      closeDelay={160}
      render={children}
      onPointerMove={({ pointerType }) => {
        // The card takes a moment to open. By then it knows everything.
        if (pointerType === "mouse") void client.prefetchQuery(profileQuery(person.handle));
      }}
      onPointerDown={() => {
        pressed = true;
        personCard.close();
      }}
      onPointerLeave={() => {
        pressed = false;
      }}
    />
  );
}

interface PersonNameProps {
  person: Person;
  className?: string;
  /** Goes along with its post from one page to another, see transitions.ts. */
  "data-travels"?: "name";
}

/** A name that opens the profile, and shows the card when you rest on it. */
export function PersonName({ person, className, ...props }: PersonNameProps) {
  return (
    <WithCard person={person}>
      <Link
        to="/$handle"
        params={{ handle: person.handle }}
        preload={false}
        dir="auto"
        className={cn(
          "truncate rounded-[3px] text-left font-strong text-ink decoration-ink/30 underline-offset-2 hover:underline",
          className,
        )}
        {...props}
      >
        {person.name}
      </Link>
    </WithCard>
  );
}

interface PersonAvatarProps {
  person: Person;
  size: 28 | 32 | 40;
  className?: string;
  style?: CSSProperties;
  "data-travels"?: "avatar";
}

export function PersonAvatar({ person, size, className, ...props }: PersonAvatarProps) {
  return (
    <WithCard person={person}>
      <Link
        to="/$handle"
        params={{ handle: person.handle }}
        preload={false}
        tabIndex={-1}
        aria-hidden
        className={cn("press block shrink-0 rounded-full", className)}
        {...props}
      >
        <Avatar person={person} size={size} />
      </Link>
    </WithCard>
  );
}
