import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type KeyboardEvent, useRef, useState } from "react";

import { Feed } from "#/features/feed/feed.tsx";
import { SearchedFor } from "#/features/feed/post-text.tsx";
import { FeedSkeleton } from "#/features/feed/skeleton.tsx";
import { MediaTiles } from "#/features/people/media-tiles.tsx";
import { PeopleList } from "#/features/people/people-list.tsx";
import { PersonRow } from "#/features/people/person-row.tsx";
import { useMe } from "#/lib/me.ts";
import { calledQuery, searchPeopleQuery, searchPostsQuery } from "#/lib/queries.ts";
import { parseQuery } from "#/shared/search.ts";
import { useCompose } from "#/state/compose.tsx";
import { useRecentSearches } from "#/state/recent-searches.ts";
import { Button } from "#/ui/button.tsx";
import { Empty } from "#/ui/empty.tsx";
import { PageHeader, useGoBack } from "#/ui/page-header.tsx";
import { Pages } from "#/ui/pages.tsx";
import { SearchInput } from "#/ui/search-input.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { Explore } from "./explore.tsx";
import { SearchHelp } from "./search-help.tsx";
import { useSuggestionList } from "./suggestions.tsx";
import { isTag, nameIn, wordsIn } from "./words.ts";

const TABS = [
  { value: "top", label: "Top" },
  { value: "latest", label: "Latest" },
  { value: "people", label: "People" },
  { value: "media", label: "Media" },
] as const;
type Tab = (typeof TABS)[number]["value"];

interface SearchPageProps {
  /** What was looked for. It is in the address, so Back returns to it and a link shows it too. */
  q: string;
  tab: Tab;
}

/** An empty field shows what is going on. Typing suggests, and Enter searches. */
export function SearchPage({ q, tab }: SearchPageProps) {
  const navigate = useNavigate();
  const { remember } = useRecentSearches();
  const goBack = useGoBack();
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(q);
  const [last, setLast] = useState(q);
  if (last !== q) {
    // Someone went back, or pressed a tag.
    setLast(q);
    setTyped(q);
  }
  const words = typed.trim();

  const search = (wanted: string) => {
    remember(wanted);
    setTyped(wanted);
    // On a phone this puts the keyboard away, which would lie over what was found.
    field.current?.blur();
    void navigate({ to: "/search", search: { q: wanted }, replace: wanted === q });
  };
  const change = (text: string) => {
    setTyped(text);
    if (!text && q) void navigate({ to: "/search", search: {} });
  };
  const suggestions = useSuggestionList(words, search);
  const isSuggesting = words !== "" && words !== q;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (isSuggesting && q) setTyped(q);
      else if (typed) change("");
      else goBack();
    } else if (isSuggesting) suggestions.field.onKeyDown(event);
  };

  return (
    <>
      <PageHeader line={false}>
        <h1 className="sr-only">Search</h1>
        <SearchInput
          {...(isSuggesting && suggestions.field)}
          ref={field}
          data-search
          value={typed}
          onChange={change}
          onKeyDown={onKeyDown}
          placeholder="Search"
          aria-label="Search"
          maxLength={200}
          autoFocus={!q}
        />
      </PageHeader>
      {isSuggesting ? (
        suggestions.list
      ) : q ? (
        <Results q={q} tab={tab} />
      ) : (
        <Explore onSearch={search} />
      )}
    </>
  );
}

function Results({ q, tab }: SearchPageProps) {
  const { person: me } = useMe();
  const compose = useCompose();
  const tagged = isTag(q);
  return (
    <SearchedFor value={wordsIn(q)}>
      <div className="hairline flex items-center max-tablet:mx-4">
        <Tabs
          value={tab}
          // Nobody is called like a tag.
          tabs={TABS.filter(({ value }) => value !== "people" || !tagged).map(
            ({ value, label }) => ({
              value,
              label,
              link: (
                <Link
                  to="/search"
                  search={{ q, tab: value === "top" ? undefined : value }}
                  replace
                />
              ),
            }),
          )}
        />
        {tagged && me && (
          <Button
            size={32}
            className="ml-auto shrink-0"
            onClick={() => compose.open({ text: `${q} ` })}
          >
            Post<span className="-ml-1 max-[23.75rem]:hidden">with this tag</span>
          </Button>
        )}
      </div>
      <Found q={q} tab={tab} />
    </SearchedFor>
  );
}

function Found({ q, tab }: SearchPageProps) {
  const name = `search ${tab} ${q}`;
  if (tab === "people")
    return (
      <PeopleList
        name={name}
        query={searchPeopleQuery(q)}
        empty={<Empty title={`Nobody called “${q}”`}>Try their handle, or a part of it.</Empty>}
      />
    );
  if (tab === "top")
    return (
      <Pages key={name} name={name} failed="This didn’t load" skeleton={<FeedSkeleton />}>
        <Top q={q} />
      </Pages>
    );
  const list = { name, query: searchPostsQuery(q, tab), empty: <NothingFound q={q} tab={tab} /> };
  return tab === "media" ? <MediaTiles {...list} /> : <Feed {...list} />;
}

/** Who is called like that, then the posts. */
function Top({ q }: { q: string }) {
  const { data } = useSuspenseInfiniteQuery(calledQuery(nameIn(q)));
  const people = data.pages[0]?.items ?? [];
  return (
    <>
      {people.length > 0 && (
        <section className="border-b border-line pt-7.5 pb-3 max-tablet:mx-4 max-tablet:pt-5">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="text-14 font-strong">People</h2>
            <Link
              to="/search"
              search={{ q, tab: "people" }}
              replace
              className="hit rounded-[3px] text-13 text-ink-3 hover-fade hover:text-ink"
            >
              See all
            </Link>
          </div>
          <div className="max-tablet:-mx-4">
            {people.slice(0, MOST_PEOPLE).map((person) => (
              <PersonRow key={person.id} person={person} />
            ))}
          </div>
        </section>
      )}
      <Feed
        name={`search top ${q}`}
        query={searchPostsQuery(q, "top")}
        empty={
          people.length > 0 ? (
            <p className="py-10 text-center text-14 text-ink-3">No posts with these words</p>
          ) : (
            <NothingFound q={q} tab="top" />
          )
        }
      />
    </>
  );
}

const MOST_PEOPLE = 3;

function NothingFound({ q, tab }: SearchPageProps) {
  const [unknown] = parseQuery(q).unknown;
  const title = tab === "media" ? `No photos or videos for “${q}”` : `Nothing for “${q}”`;
  if (!unknown)
    return (
      <Empty title={title}>
        Only posts that have gone out can be found, and only by whole words.
      </Empty>
    );
  return (
    <>
      <Empty title={title}>“{unknown}” isn’t something search understands.</Empty>
      {/* Beside the page when there is room for a column. */}
      <section className="mx-auto max-w-80 px-4 desk:hidden">
        <h2 className="mb-1 text-14 font-strong">What it does understand</h2>
        <SearchHelp />
      </section>
    </>
  );
}
