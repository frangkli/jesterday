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
  /** In a list of people who all follow you, saying so beside each of them says nothing. */
  areFollowers?: boolean;
}

/** Someone in a list of people. */
export function PersonRow({ person, action, areFollowers = false }: PersonRowProps) {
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
      className="flex items-center gap-3 py-2.5 max-tablet:px-4 max-narrow:flex-wrap max-narrow:justify-end"
    >
      <PersonAvatar person={person} size={40} />
      <span className="min-w-0 grow basis-32">
        {/* On a phone the name has a line of its own. Elsewhere both give way, so that neither is only a stub. */}
        <span className="flex items-baseline gap-1.5 max-tablet:flex-col max-tablet:gap-0">
          <PersonName person={person} className="max-w-full" />
          <span className="flex min-w-0 items-baseline gap-x-1.5 max-tablet:max-w-full max-narrow:flex-wrap">
            <span className="truncate text-14 text-ink-3">@{handle}</span>
            {relation?.followsYou && !areFollowers && <FollowsYou />}
          </span>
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
