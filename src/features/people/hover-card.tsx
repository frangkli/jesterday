import { PreviewCard } from "@base-ui/react/preview-card";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { usePendingPerson } from "#/lib/people.ts";
import { profileQuery } from "#/lib/queries.ts";
import type { Person, Profile } from "#/shared/contract.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Count, formatCount } from "#/ui/count.tsx";
import { useFloating } from "#/ui/surface.tsx";

import { FollowButton } from "./follow-button.tsx";
import { FollowsYou } from "./follows-you.tsx";
import { isPressed, personCard } from "./person-link.tsx";

/** Who someone is, without leaving the feed. One card for every name on the page. */
export function HoverCardHost() {
  const popup = useFloating("w-72 p-4");
  return (
    <PreviewCard.Root
      handle={personCard}
      onOpenChange={(open, details) => {
        if (open && isPressed()) details.cancel();
      }}
    >
      {({ payload: person }) => (
        <PreviewCard.Portal>
          <PreviewCard.Positioner
            align="start"
            alignOffset={-8}
            sideOffset={8}
            collisionPadding={12}
            className="z-40"
          >
            <PreviewCard.Popup className={popup}>
              {person && <Card key={person.id} person={person} />}
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      )}
    </PreviewCard.Root>
  );
}

const close = () => personCard.close();

function Card({ person }: { person: Person }) {
  const { data: profile } = useQuery(profileQuery(person.handle));
  const { name, handle } = person;
  return (
    <>
      <div className="flex items-start justify-between">
        <Link to="/$handle" params={{ handle }} onClick={close} tabIndex={-1} aria-hidden>
          <Avatar person={person} size={56} />
        </Link>
        {profile && <FollowButton person={profile} />}
      </div>
      <Link
        to="/$handle"
        params={{ handle }}
        onClick={close}
        className="mt-2.5 block text-15 font-strong wrap-anywhere underline-offset-2 hover:underline"
      >
        {name}
      </Link>
      <p className="flex items-center gap-1.5 text-14 text-ink-3">
        @{handle}
        {profile?.relation?.followsYou && <FollowsYou />}
      </p>
      {profile ? (
        <Details profile={profile} />
      ) : (
        <span className="skeleton mt-3.5 mb-1 block h-2.5 w-36 rounded-full" />
      )}
    </>
  );
}

function Details({ profile }: { profile: Profile }) {
  const { bio, followers, following } = usePendingPerson(profile);
  return (
    <>
      {bio && <p className="mt-2 text-14 wrap-anywhere text-ink">{bio}</p>}
      <p className="mt-2.5 flex gap-3 text-13 text-ink-3">
        <span>
          <Count value={followers} className="font-medium text-ink" />{" "}
          {followers === 1 ? "follower" : "followers"}
        </span>
        <span>
          <span className="font-medium text-ink tabular-nums">{formatCount(following)}</span>{" "}
          following
        </span>
      </p>
    </>
  );
}
