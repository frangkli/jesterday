import { useSuspenseQuery } from "@tanstack/react-query";
import { CatchBoundary, Link, useLocation } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, Suspense } from "react";

import { MediaWords } from "#/features/feed/post.tsx";
import { FollowButton } from "#/features/people/follow-button.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { SearchField } from "#/features/search/search-field.tsx";
import { isGone } from "#/lib/cache.ts";
import { useMe } from "#/lib/me.ts";
import { settle } from "#/lib/motion.ts";
import { scheduledQuery, suggestedQuery, trendsQuery } from "#/lib/queries.ts";
import { useWaiting } from "#/lib/scheduled.ts";
import type { ScheduledItem } from "#/shared/contract.ts";
import { formatCount } from "#/ui/count.tsx";
import { Day } from "#/ui/time.tsx";

const SHOWN = 3;

export function Aside() {
  const { person } = useMe();
  const { pathname } = useLocation();
  const isSearch = pathname === "/search";
  return (
    <aside className="sticky top-0 -mx-3 flex h-dvh [scrollbar-width:none] flex-col gap-8 overflow-y-auto px-3 pb-6 max-desk:hidden">
      <div className="sticky top-0 z-10 -mx-1 -mb-0.5 flex h-13 shrink-0 items-center bg-page px-1">
        {!isSearch && <SearchField />}
      </div>
      {person && (
        <>
          <Extra name={pathname}>{pathname !== "/scheduled" && <GoingOutNext />}</Extra>
          {/* The search page has its own list of people and tags. */}
          <Extra name={pathname}>{!isSearch && <WhoToFollow />}</Extra>
          <Extra name={pathname}>{!isSearch && <Trends />}</Extra>
        </>
      )}
    </aside>
  );
}

/** Nice to have. If it is late or doesn't come at all, the page does without it. */
const Extra = ({ name, children }: { name: string; children: ReactNode }) => (
  <CatchBoundary getResetKey={() => name} errorComponent={Nothing}>
    <Suspense>{children}</Suspense>
  </CatchBoundary>
);
const Nothing = () => null;

function Section({
  title,
  end,
  children,
}: {
  title: string;
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-14 font-strong">{title}</h2>
        {end}
      </div>
      {children}
    </section>
  );
}

function GoingOutNext() {
  const scheduled = useWaiting(useSuspenseQuery(scheduledQuery).data);
  if (scheduled.length === 0) return null;
  return (
    <Section
      title="Going out next"
      end={
        <Link
          to="/scheduled"
          className="hit rounded-[3px] text-13 text-ink-3 transition-colors duration-140 hover:text-ink"
        >
          See all
        </Link>
      }
    >
      <ul>
        <AnimatePresence initial={false}>
          {scheduled.slice(0, SHOWN).map((item) => (
            <m.li
              key={item.id}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={settle}
              className="overflow-y-clip"
            >
              <NextPost item={item} />
            </m.li>
          ))}
        </AnimatePresence>
      </ul>
    </Section>
  );
}

/** Words on the left, the day on the right, as everywhere else. */
function NextPost({ item: { what, post, dueAt } }: { item: ScheduledItem }) {
  let words: ReactNode = "A post you can’t see";
  if (!isGone(post)) {
    const [part] = post.parts;
    words =
      what === "repost"
        ? `Repost of ${post.author.name}`
        : part?.text || <MediaWords part={part} />;
  }
  return (
    <Link
      to="/scheduled"
      className="press group/next -mx-2 flex items-baseline gap-4 rounded-lg px-2 py-2 hover:bg-fill active:scale-100!"
    >
      <span className="line-clamp-2 min-w-0 grow text-14 text-pretty wrap-break-word text-ink-2 transition-colors duration-140 group-hover/next:text-ink">
        {words}
      </span>
      <Day at={dueAt} className="min-w-12 shrink-0 text-right text-13 text-ink-3" />
    </Link>
  );
}

function WhoToFollow() {
  const { data: people } = useSuspenseQuery(suggestedQuery);
  if (people.length === 0) return null;
  return (
    <Section title="Who to follow">
      <ul className="flex flex-col">
        {people.slice(0, SHOWN).map((person) => (
          <li key={person.id} className="flex items-center gap-3 py-2">
            <PersonAvatar person={person} size={32} />
            <span className="min-w-0 grow">
              <PersonName person={person} className="block text-14/4.5! font-medium!" />
              <span className="block truncate text-13/4 text-ink-3">@{person.handle}</span>
            </span>
            <FollowButton person={person} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Trends() {
  const { data: trends } = useSuspenseQuery(trendsQuery);
  if (trends.length === 0) return null;
  return (
    <Section title="Popular this week">
      <ul>
        {trends.slice(0, SHOWN).map(({ tag, posts }) => (
          <li key={tag}>
            <Link
              to="/search"
              search={{ q: `#${tag}` }}
              className="press group/trend -mx-2 flex items-baseline gap-4 rounded-lg px-2 py-2 hover:bg-fill active:scale-100!"
            >
              <span className="min-w-0 grow truncate text-14 text-ink-2 transition-colors duration-140 group-hover/trend:text-ink">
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
