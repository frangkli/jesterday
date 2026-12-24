import type { PersonCard } from "#/shared/contract.ts";

import { FollowButton } from "./follow-button.tsx";
import { FollowsYou } from "./follows-you.tsx";
import { PersonAvatar, PersonName } from "./person-link.tsx";

/** Someone in a list of people. */
export function PersonRow({ person }: { person: PersonCard }) {
  const { handle, bio, relation } = person;
  return (
    <div className="flex items-center gap-3 py-2.5 max-tablet:px-4">
      <PersonAvatar person={person} size={40} />
      <span className="min-w-0 grow">
        <span className="flex items-baseline gap-1.5">
          <PersonName person={person} />
          <span className="min-w-0 shrink-[3] truncate text-14 text-ink-3 max-[359px]:hidden">
            @{handle}
          </span>
          {relation?.followsYou && <FollowsYou />}
        </span>
        {bio && <span className="line-clamp-2 text-14 wrap-anywhere text-ink-2">{bio}</span>}
      </span>
      <FollowButton person={person} />
    </div>
  );
}
