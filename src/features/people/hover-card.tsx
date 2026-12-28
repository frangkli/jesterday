import { PreviewCard } from "@base-ui/react/preview-card";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { RichText } from "#/features/feed/post-text.tsx";
import { cn } from "#/lib/cn.ts";
import { isApart, usePendingPerson } from "#/lib/people.ts";
import { profileQuery } from "#/lib/queries.ts";
import type { Person, Profile } from "#/shared/contract.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Count, formatCount } from "#/ui/count.tsx";
import { useFloating } from "#/ui/surface.tsx";

import { FollowButton } from "./follow-button.tsx";
import { FollowsYou } from "./follows-you.tsx";
import { KnownFollowers } from "./known-followers.tsx";
import { isPressed, personCard } from "./person-link.tsx";

const close = () => personCard.close();

/** Who someone is, without leaving the feed. One card for every name on the page. */
export function HoverCardHost() {
  const [isOpen, setOpen] = useState(false);
  // It belongs to a name that is about to be somewhere else.
  useEffect(() => {
    if (!isOpen) return;
    addEventListener("scroll", close, { once: true, passive: true });
    return () => removeEventListener("scroll", close);
  }, [isOpen]);
  return (
    <PreviewCard.Root
      handle={personCard}
      onOpenChange={(open, details) => {
        if (open && isPressed()) details.cancel();
        else setOpen(open);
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
            {person && <Card key={person.id} person={person} />}
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      )}
    </PreviewCard.Root>
  );
}

/** Out of sight until it knows everything, so it never opens half empty and never changes size. */
function Card({ person }: { person: Person }) {
  const { data: profile } = useQuery(profileQuery(person.handle));
  const popup = useFloating("w-76 p-4");
  return (
    <PreviewCard.Popup
      className={cn(popup, !profile && "pointer-events-none scale-96 opacity-0")}
      // A link in it leads to another page, and the card stays behind.
      onClick={({ target }) => {
        if (target instanceof Element && target.closest("a")) close();
      }}
    >
      {profile && <Contents profile={profile} />}
    </PreviewCard.Popup>
  );
}

function Contents({ profile }: { profile: Profile }) {
  const { name, handle, photo, bio, followers, following, known, relation } =
    usePendingPerson(profile);
  return (
    <>
      <div className="flex items-start justify-between">
        <Link to="/$handle" params={{ handle }} tabIndex={-1} aria-hidden>
          <Avatar person={{ name, avatar: photo }} size={56} />
        </Link>
        <FollowButton person={profile} />
      </div>
      <Link
        to="/$handle"
        params={{ handle }}
        dir="auto"
        className="mt-2.5 block text-left text-15 font-strong wrap-anywhere underline-offset-2 hover:underline"
      >
        {name}
      </Link>
      <p className="flex items-center gap-1.5 text-14 text-ink-3">
        @{handle}
        {relation?.followsYou && <FollowsYou />}
      </p>
      {!isApart(profile) && (
        <>
          {bio && (
            <p dir="auto" className="mt-2 line-clamp-5 text-14 wrap-anywhere whitespace-pre-wrap">
              <RichText>{bio}</RichText>
            </p>
          )}
          <p className="mt-2.5 flex gap-3 text-13 text-ink-3">
            <span>
              <span className="font-medium text-ink tabular-nums">{formatCount(following)}</span>{" "}
              following
            </span>
            <span>
              <Count value={followers} className="font-medium text-ink" />{" "}
              {followers === 1 ? "follower" : "followers"}
            </span>
          </p>
          {known.total > 0 && <KnownFollowers handle={handle} known={known} />}
        </>
      )}
    </>
  );
}
