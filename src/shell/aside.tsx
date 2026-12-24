import {
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { CatchBoundary, Link, useLocation, useMatch } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, Suspense } from "react";

import { MediaWords } from "#/features/feed/post.tsx";
import { FollowButton } from "#/features/people/follow-button.tsx";
import { linesOf, shownIn, TileLine } from "#/features/people/media-tiles.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { SearchField } from "#/features/search/search-field.tsx";
import { SearchHelp } from "#/features/search/search-help.tsx";
import { isGone } from "#/lib/cache.ts";
import { useMe } from "#/lib/me.ts";
import { settle } from "#/lib/motion.ts";
import {
  personFeedQuery,
  postQuery,
  profileQuery,
  scheduledQuery,
  suggestedQuery,
  trendsQuery,
} from "#/lib/queries.ts";
import type { PersonCard, ScheduledItem } from "#/shared/contract.ts";
import { useCompose } from "#/state/compose.tsx";
import { formatCount } from "#/ui/count.tsx";
import { Day } from "#/ui/time.tsx";

/**
 * Three of everything fit on a small laptop. A taller screen shows more, instead of nothing under
 * them. By position, so the first HTML is right whatever the height.
 */
const ROOM = [
  "",
  "",
  "",
  "[@media(height<800px)]:hidden",
  "[@media(height<900px)]:hidden",
  "[@media(height<1060px)]:hidden",
  "[@media(height<1180px)]:hidden",
  "[@media(height<1300px)]:hidden",
];

/** What belongs beside the page that is open. */
export function Aside() {
  const { person } = useMe();
  const { pathname } = useLocation();
  const post = useMatch({ from: "/_app/$handle/post/$postId", shouldThrow: false });
  const profile = useMatch({ from: "/_app/$handle/_profile", shouldThrow: false });
  const theirs = profile && profile.params.handle !== person?.handle ? profile.params.handle : null;
  const isSearch = pathname === "/search";
  const hasNext = person && !post && !theirs && pathname !== "/scheduled";
  const place = post?.params.postId ?? pathname;
  return (
    <aside className="sticky top-0 -mx-3 flex h-dvh [scrollbar-width:none] flex-col gap-8 overflow-y-auto px-3 pb-4 max-desk:hidden">
      <div className="sticky top-0 z-10 -mx-1 -mb-0.5 flex h-13 shrink-0 items-center bg-page px-1">
        {!isSearch && <SearchField />}
      </div>
      {!person && <NewHere />}
      <Extra name={place}>{post && <InThisPost id={post.params.postId} />}</Extra>
      <Extra name={place}>{theirs && <Photos handle={theirs} />}</Extra>
      <Extra name={place}>{hasNext && <GoingOutNext />}</Extra>
      {isSearch ? (
        <Section title="Look closer">
          <SearchHelp />
        </Section>
      ) : (
        <>
          <Extra name={place}>
            <WhoToFollow except={theirs} />
          </Extra>
          <Extra name={place}>
            <Trends />
          </Extra>
        </>
      )}
      <Footer />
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

interface SectionProps {
  title: string;
  end?: ReactNode;
  children: ReactNode;
}

const Section = ({ title, end, children }: SectionProps) => (
  <section>
    <div className="mb-1 flex items-baseline justify-between">
      <h2 className="text-14 font-strong">{title}</h2>
      {end}
    </div>
    {children}
  </section>
);

const quietLink =
  "hit rounded-[3px] text-13 text-ink-3 transition-colors duration-140 hover:text-ink";

/** For someone who followed a link here. */
const NewHere = () => (
  <Section title="New here?">
    <p className="text-14 text-pretty text-ink-2">
      Everything posted here was written at least a week ago, and most of it a month. Nobody can
      change it in between.
    </p>
    <div className="mt-3 flex items-center gap-4">
      <Link
        to="/sign-in"
        className="press hit flex h-9 items-center rounded-lg bg-solid px-3.5 text-14 font-medium text-on-solid shadow-solid select-none hover:bg-solid-hover"
      >
        Sign in
      </Link>
      <Link to="/about" className={quietLink}>
        How it works
      </Link>
    </div>
  </Section>
);

function GoingOutNext() {
  const { data: scheduled } = useSuspenseQuery(scheduledQuery);
  if (scheduled.length === 0) return null;
  return (
    <Section
      title="Going out next"
      end={
        <Link to="/scheduled" className={quietLink}>
          See all
        </Link>
      }
    >
      <ul>
        <AnimatePresence initial={false}>
          {scheduled.slice(0, 3).map((item) => (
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

/** Who wrote it, whom it quotes and who is in the photos. */
function InThisPost({ id }: { id: string }) {
  const { data } = useSuspenseQuery(postQuery(id));
  if (isGone(data.post)) return null;
  const { author, quote, tagged } = data.post;
  const people = [author, ...(quote && !isGone(quote) ? [quote.author] : []), ...tagged];
  const handles = [...new Set(people.map(({ handle }) => handle))].slice(0, 3);
  return (
    <Section title={handles.length === 1 ? "Written by" : "In this post"}>
      <Profiles handles={handles} />
    </Section>
  );
}

function Profiles({ handles }: { handles: string[] }) {
  const profiles = useSuspenseQueries({ queries: handles.map((handle) => profileQuery(handle)) });
  return (
    <ul>
      {profiles.map(({ data: person }) => (
        <li key={person.id} className="py-2">
          <Person person={person} />
          {person.bio && (
            <p
              dir="auto"
              className="mt-1.5 line-clamp-3 text-14 text-pretty wrap-anywhere text-ink-2"
            >
              {person.bio}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The latest photos, for whoever is getting to know them. */
function Photos({ handle }: { handle: string }) {
  const { data } = useSuspenseInfiniteQuery(personFeedQuery(handle, "media"));
  const { pathname } = useLocation();
  const shown = shownIn(data.pages);
  // Whole lines only, and not beside the page that is full of them.
  const lines = linesOf(shown.slice(0, shown.length < 6 ? 3 : 6));
  if (shown.length < 3 || pathname.endsWith("/media")) return null;
  return (
    <Section
      title="Photos"
      end={
        <Link to="/$handle/media" params={{ handle }} resetScroll={false} className={quietLink}>
          See all
        </Link>
      }
    >
      <div className="pt-1">
        {lines.map((line) => (
          <TileLine key={line[0]?.post.id} item={line} />
        ))}
      </div>
    </Section>
  );
}

function WhoToFollow({ except }: { except: string | null }) {
  const { data: suggested } = useSuspenseQuery(suggestedQuery);
  const people = suggested.filter(({ handle }) => handle !== except);
  if (people.length === 0) return null;
  return (
    <Section title="Who to follow">
      <ul>
        {people.slice(0, ROOM.length).map((person, index) => (
          <li key={person.id} className={`py-2 ${ROOM[index]}`}>
            <Person person={person} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

const Person = ({ person }: { person: PersonCard }) => (
  <div className="flex items-center gap-3">
    <PersonAvatar person={person} size={32} />
    <span className="min-w-0 grow">
      <PersonName person={person} className="block text-14/4.5! font-medium!" />
      <span className="block truncate text-13/4 text-ink-3">@{person.handle}</span>
    </span>
    <FollowButton person={person} />
  </div>
);

function Trends() {
  const { data: trends } = useSuspenseQuery(trendsQuery);
  if (trends.length === 0) return null;
  return (
    <Section title="Popular this week">
      <ul>
        {trends.slice(0, ROOM.length).map(({ tag, posts }, index) => (
          <li key={tag} className={ROOM[index]}>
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

/** Ends the column on the same line as your account on the other side. */
function Footer() {
  const { person } = useMe();
  const { setShortcutsOpen } = useCompose();
  return (
    <footer className="mt-auto flex h-13 shrink-0 items-center gap-5">
      <Link to="/about" className={quietLink}>
        How it works
      </Link>
      <button type="button" onClick={() => setShortcutsOpen(true)} className={quietLink}>
        Shortcuts
      </button>
      {person && (
        <Link to="/settings" className={quietLink}>
          Settings
        </Link>
      )}
    </footer>
  );
}
