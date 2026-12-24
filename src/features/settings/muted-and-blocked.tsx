import { PeopleList } from "#/features/people/people-list.tsx";
import { PersonRow } from "#/features/people/person-row.tsx";
import { useBlock, useMute, usePendingPerson } from "#/lib/people.ts";
import { blockedQuery, mutedQuery } from "#/lib/queries.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { StateButton } from "#/ui/state-button.tsx";

export const MutedPeople = () => (
  <>
    <TitleHeader title="Muted people" back />
    <PeopleList
      name="muted"
      query={mutedQuery}
      row={Muted}
      empty={
        <Empty title="Nobody is muted">
          Mute someone from their profile and their posts stay out of your feeds. They won’t know.
        </Empty>
      }
    />
  </>
);

export const BlockedPeople = () => (
  <>
    <TitleHeader title="Blocked people" back />
    <PeopleList
      name="blocked"
      query={blockedQuery}
      row={Blocked}
      empty={
        <Empty title="Nobody is blocked">
          Block someone from their profile, and neither of you sees what the other posts.
        </Empty>
      }
    />
  </>
);

// Someone who is let go stays where they are until you leave, so a slip is easy to undo.

function Muted({ item }: { item: PersonCard }) {
  const { relation, name } = usePendingPerson(item);
  const mute = useMute();
  const isOn = relation?.muting ?? false;
  return (
    <PersonRow
      person={item}
      action={
        <StateButton
          isOn={isOn}
          start="Mute"
          now="Muted"
          stop="Unmute"
          about={name}
          onPress={() => mute(item, !isOn)}
        />
      }
    />
  );
}

function Blocked({ item }: { item: PersonCard }) {
  const { relation, name } = usePendingPerson(item);
  const block = useBlock();
  const isOn = relation?.blocking ?? false;
  return (
    <PersonRow
      person={item}
      action={
        <StateButton
          isOn={isOn}
          start="Block"
          now="Blocked"
          stop="Unblock"
          about={name}
          onPress={() => block(item, !isOn)}
        />
      }
    />
  );
}
