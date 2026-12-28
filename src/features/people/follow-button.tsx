import { useMe } from "#/lib/me.ts";
import { useBlock, useFollow, usePendingPerson } from "#/lib/people.ts";
import { toast } from "#/lib/toast.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { StateButton } from "#/ui/state-button.tsx";

/** Follows someone, or unblocks them first. Not there for yourself, or when they blocked you. */
export function FollowButton({ person }: { person: PersonCard }) {
  const shown = usePendingPerson(person);
  const { person: me } = useMe();
  const follow = useFollow();
  const block = useBlock();
  const { relation, name } = shown;
  if (relation?.blocking)
    return (
      <StateButton
        isOn
        start="Follow"
        now="Blocked"
        stop="Unblock"
        about={name}
        onPress={() => block(person, false, () => toast(`Unblocked ${name}`))}
      />
    );
  // Signed out nobody has a relation, and pressing leads to the sign-in page.
  if (relation?.blockedBy || (me && !relation)) return null;
  return (
    <StateButton
      isOn={relation?.following ?? false}
      start="Follow"
      now="Following"
      stop="Unfollow"
      about={name}
      onPress={() => follow(shown)}
    />
  );
}
