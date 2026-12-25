import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useRefreshFeed } from "#/features/feed/new-posts.tsx";
import { PersonRow } from "#/features/people/person-row.tsx";
import { useMe } from "#/lib/me.ts";
import { suggestedQuery } from "#/lib/queries.ts";
import { useCompose } from "#/state/compose.tsx";
import { Button } from "#/ui/button.tsx";
import { Empty } from "#/ui/empty.tsx";

/** A home feed with nothing in it. For someone new that is the first thing they see. */
export function NothingYet({ feed }: { feed: string }) {
  const compose = useCompose();
  if (feed === "following") return <NobodyYet />;
  if (feed !== "for-you")
    return (
      <Empty title="Nothing here yet">
        Posts by the people in this list show up here as they go out.
      </Empty>
    );
  return (
    <Empty
      title="Nothing has gone out yet"
      action={{ label: "Write something", onClick: () => compose.open() }}
    >
      Whatever people write here waits for a week at least. The first posts show up on their day.
    </Empty>
  );
}

/** Explains the wait, and helps with what can be done about it now. */
export function NobodyYet() {
  const { person } = useMe();
  const refreshFeed = useRefreshFeed();
  const isFollowing = person !== null && person.following > 0;
  // The words stay while someone goes down the list, or it would move under their finger.
  const [wasFollowing] = useState(isFollowing);
  return (
    <section className="pt-8">
      <div className="max-tablet:px-4">
        <div className="flex min-h-8 items-center justify-between gap-4">
          <h2 className="text-18 font-strong">
            {wasFollowing ? "Quiet so far" : "Follow a few people"}
          </h2>
          <Button
            size={32}
            inert={!isFollowing}
            onClick={() => void refreshFeed("following")}
            className="inert:opacity-0"
          >
            {wasFollowing ? "Look again" : "Show their posts"}
          </Button>
        </div>
        <p className="mt-1 max-w-120 text-15 text-pretty text-ink-2">
          {wasFollowing
            ? "Nothing by the people you follow has gone out yet. Posts wait for a week at least, and show up here on their day."
            : "Their posts show up here on the day they go out. Everyone’s wait for a week at least, so it can be quiet at first."}
        </p>
      </div>
      <Suggestions />
    </section>
  );
}

function Suggestions() {
  const { data: people = [] } = useQuery(suggestedQuery);
  if (people.length === 0) return null;
  return (
    <div data-suggestions className="mt-7">
      <h3 className="mb-1 text-14 font-strong max-tablet:px-4">Who to follow</h3>
      {people.map((one) => (
        <PersonRow key={one.id} person={one} />
      ))}
    </div>
  );
}
