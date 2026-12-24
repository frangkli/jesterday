import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useRef } from "react";

import { Pages } from "#/features/feed/feed.tsx";
import { PeopleSkeleton } from "#/features/people/people-list.tsx";
import { PersonRow } from "#/features/people/person-row.tsx";
import { suggestedQuery, trendsQuery } from "#/lib/queries.ts";
import { forgetAllSearches, forgetSearch, useRecentSearches } from "#/state/recent-searches.ts";
import { formatCount } from "#/ui/count.tsx";
import { Gliding } from "#/ui/gliding.tsx";
import { ClockIcon, SmallCloseIcon } from "#/ui/icons.tsx";

/** For someone without anything to look for yet: what they looked for before, and what is going on. */
export function Explore({ onSearch }: { onSearch: (words: string) => void }) {
  return (
    <>
      <Recent onSearch={onSearch} />
      <Pages name="explore" failed="This didn’t load" skeleton={<PeopleSkeleton />}>
        <Trends />
        <Suggested />
      </Pages>
    </>
  );
}

interface SectionProps {
  title: string;
  end?: ReactNode;
  children: ReactNode;
}

const Section = ({ title, end, children }: SectionProps) => (
  <section className="pt-7 first:pt-5 max-tablet:pt-5 max-tablet:first:pt-2">
    <div className="mb-1 flex items-baseline justify-between max-tablet:px-4">
      <h2 className="text-14 font-strong">{title}</h2>
      {end}
    </div>
    {children}
  </section>
);

function Recent({ onSearch }: { onSearch: (words: string) => void }) {
  const searches = useRecentSearches();
  const box = useRef<HTMLUListElement>(null);
  if (searches.length === 0) return null;
  return (
    <Section
      title="Recent"
      end={
        <button
          type="button"
          onClick={forgetAllSearches}
          className="hit rounded-[3px] text-13 text-ink-3 transition-colors duration-140 hover:text-ink"
        >
          Clear
        </button>
      }
    >
      <Gliding box={box}>
        <ul ref={box} className="-mx-2 max-tablet:mx-0 max-tablet:px-2">
          {searches.map((words) => (
            <li
              key={words}
              data-key={words}
              className="flex h-10 items-center rounded-lg pr-1 hover:bg-fill max-tablet:h-11"
            >
              <button
                type="button"
                onClick={() => onSearch(words)}
                className="flex h-full min-w-0 grow items-center gap-3 rounded-lg px-2 text-left text-15 select-none"
              >
                <ClockIcon className="shrink-0 text-ink-3" />
                <span dir="auto" className="truncate">
                  {words}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Forget ${words}`}
                onClick={() => forgetSearch(words)}
                className="press hit flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-fill hover:text-ink"
              >
                <SmallCloseIcon />
              </button>
            </li>
          ))}
        </ul>
      </Gliding>
    </Section>
  );
}

function Trends() {
  const { data: trends } = useSuspenseQuery(trendsQuery);
  if (trends.length === 0) return null;
  return (
    <Section title="Popular this week">
      <ul className="-mx-2 max-tablet:mx-0 max-tablet:px-2">
        {trends.map(({ tag, posts }) => (
          <li key={tag}>
            <Link
              to="/search"
              search={{ q: `#${tag}` }}
              className="flex h-10 items-center justify-between gap-4 rounded-lg px-2 text-15 select-none hover:bg-fill max-tablet:h-11"
            >
              <span dir="auto" className="truncate">
                #{tag}
              </span>
              <span className="shrink-0 text-13 text-ink-3 tabular-nums">
                {formatCount(posts)} {posts === 1 ? "post" : "posts"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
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
