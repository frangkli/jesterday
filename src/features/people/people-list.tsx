import {
  type InfiniteData,
  type QueryKey,
  type UseSuspenseInfiniteQueryOptions,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import type { ComponentType, ReactNode } from "react";

import { More, Pages } from "#/features/feed/feed.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import type { PersonCard } from "#/shared/contract.ts";

import { PeopleSkeleton } from "./people-skeleton.tsx";
import { PersonRow } from "./person-row.tsx";

interface PeoplePage {
  items: PersonCard[];
  next: string | null;
}

interface PeopleListProps {
  /** Names the list, for remembering how tall its rows are. */
  name: string;
  query: UseSuspenseInfiniteQueryOptions<
    PeoplePage,
    Error,
    InfiniteData<PeoplePage, string | undefined>,
    QueryKey,
    string | undefined
  >;
  empty: ReactNode;
  /** Draws one of them, where there is something else to do than to follow. */
  row?: ComponentType<{ item: PersonCard }>;
}

/** A list of people with everything around it, like `Feed` for posts. */
export const PeopleList = (props: PeopleListProps) => (
  <Pages
    key={props.name}
    name={props.name}
    failed="The list didn’t load"
    skeleton={<PeopleSkeleton />}
  >
    <People {...props} />
  </Pages>
);

const Entry = ({ item }: { item: PersonCard }) => <PersonRow person={item} />;

function People({ name, query, empty, row = Entry }: PeopleListProps) {
  const list = useSuspenseInfiniteQuery(query);
  const people = list.data.pages.flatMap(({ items }) => items);
  if (people.length === 0) return empty;
  return (
    <>
      <Rows name={name} items={people} keyOf={({ id }) => id} row={row} />
      <More query={list} skeleton={<PeopleSkeleton count={2} />} />
    </>
  );
}
