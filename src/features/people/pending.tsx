import { useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useState } from "react";

import { FeedSkeleton } from "#/features/feed/feed.tsx";
import { findPerson } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";
import { BackButton, PageHeader } from "#/shell/page-header.tsx";
import { Avatar } from "#/ui/avatar.tsx";

import { PeopleSkeleton } from "./people-list.tsx";
import { Name, placeOf } from "./profile-header.tsx";

const Bar = ({ className }: { className: string }) => (
  <span className={cn("skeleton block h-2.5 rounded-full", className)} />
);

/**
 * While a profile is on its way. Whoever leads here was named on the page before, so their name and
 * photo are there from the start, and everything else has its place.
 */
export function PendingProfile() {
  const { handle = "" } = useParams({ strict: false });
  const { person: me } = useMe();
  const client = useQueryClient();
  const [person] = useState(() => findPerson(client, handle));
  return (
    <>
      <PageHeader>
        {handle !== me?.handle && <BackButton />}
        <p className="text-15 font-strong">Profile</p>
      </PageHeader>
      <div role="status" aria-label="Loading profile" className="max-tablet:px-4">
        {person?.hasBanner && <span className={cn("skeleton block", placeOf.banner)} />}
        <div className={placeOf.who}>
          {person ? (
            <Avatar person={person} size={80} />
          ) : (
            <span className="skeleton size-20 rounded-full" />
          )}
          <div className={placeOf.name}>
            {person ? <Name>{person.name}</Name> : <Bar className="my-[11px] h-3.5 w-40" />}
            <p className="text-15 text-ink-3">@{handle}</p>
          </div>
          <span className="skeleton mr-8 h-8 w-21 rounded-lg" />
        </div>
        <Bar className="mt-[22px] w-64 max-w-full" />
        <div className="mt-[17px] flex justify-between">
          <Bar className="w-24" />
          <Bar className="w-28" />
        </div>
        <Bar className="mt-[17px] w-52" />
        <div className="mt-[13px] flex h-13 items-center gap-6 border-b border-line">
          {["w-10", "w-12", "w-14", "w-11"].map((width) => (
            <Bar key={width} className={width} />
          ))}
        </div>
      </div>
      <FeedSkeleton count={3} />
    </>
  );
}

/** While it isn't known yet whose followers they are. */
export const PendingPeople = () => (
  <>
    <PageHeader>
      <BackButton />
      <span className="skeleton h-2.5 w-28 rounded-full" />
    </PageHeader>
    <div className="pt-13">
      <PeopleSkeleton />
    </div>
  </>
);
