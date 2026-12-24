import { useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";

import type { PersonCard } from "#/shared/contract.ts";

import { FollowButton } from "./follow-button.tsx";
import { FollowsYou } from "./follows-you.tsx";
import { PersonAvatar, PersonName } from "./person-link.tsx";

interface PersonRowProps {
  person: PersonCard;
  /** What you can do here. Without it you can follow them. */
  action?: ReactNode;
}

/** Someone in a list of people. */
export function PersonRow({ person, action }: PersonRowProps) {
  const { handle, bio, relation } = person;
  const router = useRouter();
  return (
    <div
      // The name is the link. This is for everything around it.
      onClick={({ target }) => {
        if (!(target instanceof Element) || target.closest("a, button")) return;
        if (!getSelection()?.toString())
          void router.navigate({ to: "/$handle", params: { handle } });
      }}
      className="flex items-center gap-3 py-2.5 max-tablet:px-4"
    >
      <PersonAvatar person={person} size={40} />
      <span className="min-w-0 grow">
        <span className="flex items-baseline gap-1.5">
          <PersonName person={person} />
          <span className="min-w-0 shrink-[3] truncate text-14 text-ink-3 max-[359px]:hidden">
            @{handle}
          </span>
          {relation?.followsYou && (
            <span className="shrink-0 max-[359px]:hidden">
              <FollowsYou />
            </span>
          )}
        </span>
        {bio && (
          <span dir="auto" className="line-clamp-2 text-14 wrap-anywhere text-ink-2">
            {bio}
          </span>
        )}
      </span>
      {action ?? <FollowButton person={person} />}
    </div>
  );
}
