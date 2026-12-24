import { useState } from "react";

import { cn } from "#/lib/cn.ts";
import { useFollow, usePendingPerson } from "#/lib/people.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";

/** Keeps one width in both states, so nothing around it moves. Not there for yourself. */
export function FollowButton({ person }: { person: PersonCard }) {
  const { relation, name, ...rest } = usePendingPerson(person);
  const follow = useFollow();
  // Says "Following" right after you follow, and only offers to stop once you come back to it.
  const [pressed, setPressed] = useState(false);
  if (!relation) return null;
  const { following } = relation;
  return (
    <Button
      size={32}
      variant={following ? "soft" : "outline"}
      aria-pressed={following}
      aria-label={`${following ? "Unfollow" : "Follow"} ${name}`}
      onClick={() => {
        setPressed(true);
        follow({ ...rest, name, relation });
      }}
      onPointerLeave={() => setPressed(false)}
      className="group/follow w-21"
    >
      {following ? (
        <>
          <span className={cn(!pressed && "group-hover/follow:hidden")}>Following</span>
          <span className={cn("hidden", !pressed && "group-hover/follow:inline")}>Unfollow</span>
        </>
      ) : (
        "Follow"
      )}
    </Button>
  );
}
