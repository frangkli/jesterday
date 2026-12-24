import { type QueryClient, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "@tanstack/react-router";
import { createContext, use, useDeferredValue, useEffect, useState } from "react";

import { PeopleList } from "#/features/people/people-list.tsx";
import { PersonRow } from "#/features/people/person-row.tsx";
import { useList, useListChanges } from "#/lib/lists.ts";
import { load } from "#/lib/load.ts";
import { useMe } from "#/lib/me.ts";
import { listPeopleQuery, searchPeopleQuery } from "#/lib/queries.ts";
import type { List, PersonCard } from "#/shared/contract.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { SearchInput } from "#/ui/search-input.tsx";
import { StateButton } from "#/ui/state-button.tsx";
import { Tabs } from "#/ui/tabs.tsx";

type What = "members" | "followers";
const TABS = [
  { value: "members", label: "In this list", to: "/lists/$listId/members" },
  { value: "followers", label: "Followers", to: "/lists/$listId/followers" },
] as const satisfies { value: What; label: string; to: string }[];

export function ListPeopleHeader({ id }: { id: string }) {
  const { name, private: isPrivate } = useList(id);
  const { pathname } = useLocation();
  return (
    <>
      <TitleHeader title={name} back />
      {/* Nobody else can follow a private one. */}
      {!isPrivate && (
        <div className="max-tablet:px-4">
          <Tabs
            value={pathname.endsWith("/followers") ? "followers" : "members"}
            tabs={TABS.map(({ value, label, to }) => ({
              value,
              label,
              link: <Link to={to} params={{ listId: id }} replace />,
            }))}
            className="border-b border-line"
          />
        </div>
      )}
    </>
  );
}

interface LoaderArgs {
  context: { queryClient: QueryClient };
  params: { listId: string };
}

/** Who is in a list, and who follows it. */
export const listPeople = (what: What) => ({
  loader: ({ context: { queryClient }, params: { listId } }: LoaderArgs) =>
    load(queryClient.ensureInfiniteQueryData(listPeopleQuery(listId, what))),
  component: function ListPeople() {
    const { listId } = useParams({ from: "/_app/lists/$listId/_people" });
    const list = useList(listId);
    const { person: me } = useMe();
    if (what === "members" && list.owner.id === me?.id) return <OwnMembers list={list} />;
    return (
      <PeopleList
        name={`list ${listId} ${what}`}
        query={listPeopleQuery(listId, what)}
        empty={
          <Empty title="Nobody yet">
            {what === "members"
              ? "When someone is added to this list, they show up here."
              : "When someone follows this list, they show up here."}
          </Empty>
        }
      />
    );
  },
});

interface Members {
  list: List;
  isIn: (person: PersonCard) => boolean;
  set: (person: PersonCard, on: boolean) => void;
}
const MembersContext = createContext<Members | null>(null);

/** Your own list: people you take out stay where they are until you leave, so a slip is easy to undo. */
function OwnMembers({ list }: { list: List }) {
  const client = useQueryClient();
  const { setMember } = useListChanges();
  const [typed, setTyped] = useState("");
  const words = useDeferredValue(typed.trim());
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
  const query = listPeopleQuery(list.id, "members");
  const { data, hasNextPage, isFetching, fetchNextPage } = useInfiniteQuery(query);

  // To say who is in it already, all of them have to be here.
  const needsMore = words !== "" && hasNextPage && !isFetching;
  useEffect(() => {
    if (needsMore) void fetchNextPage();
  }, [needsMore, fetchNextPage]);

  const members = new Set(data?.pages.flatMap(({ items }) => items.map(({ id }) => id)));
  const set = (person: PersonCard, on: boolean) => {
    const say = (isIn: boolean) => setChanged((now) => new Map(now).set(person.id, isIn));
    say(on);
    setMember(list, person, on, {
      onDone: () => {
        if (on) void client.invalidateQueries({ queryKey: query.queryKey });
      },
      onFail: () => say(!on),
    });
  };
  return (
    <MembersContext value={{ list, isIn: ({ id }) => changed.get(id) ?? members.has(id), set }}>
      <div className="py-3 max-tablet:px-4">
        <SearchInput
          value={typed}
          onChange={setTyped}
          placeholder="Add people by name or handle"
          aria-label="Add people"
        />
      </div>
      {words ? (
        <PeopleList
          name={`add to ${list.id}: ${words}`}
          query={searchPeopleQuery(words)}
          row={Member}
          empty={<Empty title={`Nobody called “${words}”`}>Try their handle.</Empty>}
        />
      ) : (
        <PeopleList
          name={`list ${list.id} members`}
          query={query}
          row={Member}
          empty={
            <Empty title="Nobody in it yet">
              Look for people above. Their posts show up in the list as they go out.
            </Empty>
          }
        />
      )}
    </MembersContext>
  );
}

function Member({ item: person }: { item: PersonCard }) {
  const members = use(MembersContext);
  if (!members) return null;
  const isIn = members.isIn(person);
  return (
    <PersonRow
      person={person}
      action={
        <StateButton
          isOn={isIn}
          start="Add"
          now="Added"
          stop="Remove"
          about={person.name}
          onPress={() => members.set(person, !isIn)}
        />
      }
    />
  );
}
