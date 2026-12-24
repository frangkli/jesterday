import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, Suspense, useDeferredValue, useState } from "react";

import { Feed } from "#/features/feed/feed.tsx";
import { SearchedFor } from "#/features/feed/post-text.tsx";
import { PeopleList } from "#/features/people/people-list.tsx";
import { PersonRow } from "#/features/people/person-row.tsx";
import { useMe } from "#/lib/me.ts";
import { searchPeopleQuery, searchPostsQuery, suggestedQuery } from "#/lib/queries.ts";
import { PageHeader, useGoBack } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { SearchField } from "./search-field.tsx";

const TABS = [
  { value: "top", label: "Top" },
  { value: "latest", label: "Latest" },
  { value: "people", label: "People" },
  { value: "media", label: "Photos" },
] as const;
type Tab = (typeof TABS)[number]["value"];

/** The words are in the address, so coming back finds the same results and a link shows them too. */
export function SearchPage({ q, tab }: { q: string; tab: Tab }) {
  const navigate = useNavigate();
  const goBack = useGoBack();
  const { person } = useMe();
  const [typed, setTyped] = useState(q);
  const [last, setLast] = useState(q);
  if (last !== q) {
    setLast(q);
    // Someone went back or pressed a hashtag. Their own typing gets here through the address too.
    if (typed.trim() !== q) setTyped(q);
  }
  const words = useDeferredValue(q);

  const search = (text: string) => {
    setTyped(text);
    void navigate({
      to: "/search",
      search: { q: text.trim() || undefined, tab: tab === "top" ? undefined : tab },
      replace: true,
      resetScroll: false,
    });
  };
  const empty = <Empty title={`Nothing for “${words}”`}>Try a name, or a word from a post.</Empty>;

  return (
    <>
      <PageHeader line={false}>
        <h1 className="sr-only">Search</h1>
        <SearchField value={typed} onChange={search} onLeave={goBack} autoFocus={!q} />
      </PageHeader>
      {!words && person && (
        <Suspense>
          <Suggested />
        </Suspense>
      )}
      {words && (
        <SearchedFor value={words.toLowerCase()}>
          <div className="max-tablet:px-4">
            <Tabs
              value={tab}
              tabs={TABS.map(({ value, label }) => ({
                value,
                label,
                link: (
                  <Link
                    to="/search"
                    search={{ q, tab: value === "top" ? undefined : value }}
                    replace
                  />
                ),
              }))}
              className="border-b border-line"
            />
          </div>
          {tab === "people" ? (
            <PeopleList
              name={`search people ${words}`}
              query={searchPeopleQuery(words)}
              empty={empty}
            />
          ) : (
            <Feed
              name={`search ${tab} ${words}`}
              query={searchPostsQuery(words, tab)}
              empty={empty}
            />
          )}
        </SearchedFor>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pt-[30px] max-tablet:pt-4">
      <h2 className="mb-1 text-14 font-strong max-tablet:px-4">{title}</h2>
      {children}
    </section>
  );
}

function Suggested() {
  const { data: people } = useSuspenseQuery(suggestedQuery);
  if (people.length === 0) return null;
  return (
    <Section title="Who to follow">
      {people.map((person) => (
        <PersonRow key={person.id} person={person} />
      ))}
    </Section>
  );
}
