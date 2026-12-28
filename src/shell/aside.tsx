import { useQuery, useSuspenseInfiniteQuery, useSuspenseQuery } from "@tanstack/react-query";
import { CatchBoundary, Link, useLocation, useMatch } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, Suspense } from "react";

import { PartWords } from "#/features/feed/post.tsx";
import { FollowButton } from "#/features/people/follow-button.tsx";
import { linesOf, shownIn, TileLine } from "#/features/people/media-tiles.tsx";
import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import { peopleIn } from "#/features/post/people-in.ts";
import { SearchField } from "#/features/search/search-field.tsx";
import { SearchHelp } from "#/features/search/search-help.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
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
import type { Person, ScheduledItem } from "#/shared/contract.ts";
import { useCompose } from "#/state/compose.tsx";
import { isGoingOut, useWaiting } from "#/state/scheduled.ts";
import { formatCount } from "#/ui/count.tsx";
import { Glide } from "#/ui/glide.tsx";
import { SitePages } from "#/ui/site-pages.tsx";
import { Day } from "#/ui/time.tsx";

/**
 * How many of your own posts there is room for, by the height of the screen. The other lists stay
 * short, so this fills the column. By position, so the first HTML is right whatever the height.
 */
const ROOM = [
  "",
  "",
  "",
  "[@media(height<53.75rem)]:hidden",
  "[@media(height<56.25rem)]:hidden",
  "[@media(height<61.25rem)]:hidden",
  "[@media(height<66.25rem)]:hidden",
  "[@media(height<66.25rem)]:hidden",
];
/** Of the other lists. */
const FEW = 3;

/** What belongs beside the page that is open. */
export function Aside() {
  const { person } = useMe();
  const { pathname } = useLocation();
  const postId = useOpen("/_app/$handle/post/$postId")?.postId;
  const handle = useOpen("/_app/$handle/_profile")?.handle;
  const theirs = handle !== person?.handle ? handle : undefined;
  // The page itself asks for it.
  const { data } = useQuery({ ...postQuery(postId ?? ""), enabled: false });
  const inPost = postId && data ? peopleIn(data.post, person) : [];
  const isSearch = pathname === "/search";
  const hasNext = person && !postId && !theirs && pathname !== "/scheduled";
  const place = postId ?? pathname;
  return (
    <aside className="sticky top-0 -mx-3 flex h-dvh [scrollbar-width:none] flex-col gap-8 overflow-y-auto px-3 pb-4 max-desk:hidden">
      <div className="sticky top-0 z-10 -mx-1 -mb-0.5 flex h-13 shrink-0 items-center bg-page px-1">
        {!isSearch && <SearchField />}
      </div>
      {!person && <NewHere />}
      {inPost.length > 0 && <InThisPost key={postId} people={inPost} />}
      <Extra name={place}>{theirs && <Photos handle={theirs} />}</Extra>
      <Extra name={place}>{hasNext && <GoingOutNext />}</Extra>
      {isSearch ? (
        <Section title="Narrow it down">
          <SearchHelp />
        </Section>
      ) : (
        <>
          <Extra name={place}>
            <WhoToFollow except={[theirs, ...inPost.map((one) => one.handle)]} />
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

/** What the open page is about, or nothing when it turned out not to be there. */
function useOpen<From extends "/_app/$handle/post/$postId" | "/_app/$handle/_profile">(from: From) {
  const match = useMatch({ from, shouldThrow: false });
  return match && match.status !== "notFound" && match.status !== "error" ? match.params : null;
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
  className?: string;
}

const Section = ({ title, end, children, className }: SectionProps) => (
  <section className={className}>
    <div className="mb-1 flex items-baseline justify-between">
      <h2 className="text-14 font-strong">{title}</h2>
      {end}
    </div>
    {children}
  </section>
);

const quietLink = "hit rounded-[3px] text-13 text-ink-3 hover-fade hover:text-ink";

/** For someone who followed a link here. */
const NewHere = () => (
  <Section title="New here?">
    <p className="text-14 text-pretty text-ink-2">
      Everything posted here was written at least a week ago, and most of it a month. Nobody can
      change it in between.
    </p>
  </Section>
);

function GoingOutNext() {
  const scheduled = useWaiting(useSuspenseQuery(scheduledQuery).data).filter(isGoingOut);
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
          {scheduled.slice(0, ROOM.length).map((item, index) => (
            <m.li
              key={item.id}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={settle}
              className={cn("overflow-y-clip", ROOM[index])}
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
    words = what === "repost" ? `Repost of ${post.author.name}` : <PartWords part={part} />;
  }
  return (
    <Link
      to="/scheduled"
      className="press group/next -mx-2 flex items-baseline gap-4 rounded-lg px-2 py-2 hover:bg-fill active:scale-100!"
    >
      <span
        dir="auto"
        className="line-clamp-2 min-w-0 grow text-14 text-pretty wrap-break-word text-ink-2 hover-fade group-hover/next:text-ink group-hover/next:duration-0"
      >
        {words}
      </span>
      <Day at={dueAt} className="min-w-12 shrink-0 text-right text-13 text-ink-3" />
    </Link>
  );
}

/** Who wrote it, whom it quotes and who is in the photos. */
function InThisPost({ people }: { people: Person[] }) {
  return (
    <Section title={people.length === 1 ? "Written by" : "In this post"}>
      <ul>
        {people.map((person) => (
          <li key={person.id} className="py-2">
            <WithBio person={person} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Their name came with the post. The rest usually did too, or else it follows. */
function WithBio({ person }: { person: Person }) {
  const { data: profile, isPending } = useQuery(profileQuery(person.handle));
  return (
    <>
      <PersonLine person={person} action={profile && <FollowButton person={profile} />} />
      {/* What is below moves along when a bio is longer or shorter than what stood in for it. */}
      <Glide value={{ kind: isPending ? "waiting" : "there", bio: profile?.bio }}>
        {({ kind, bio }) =>
          kind === "waiting" ? (
            <span className="mt-3 mb-1.5 flex flex-col gap-2.5">
              <span className="skeleton h-2.5 rounded-full" />
              <span className="skeleton h-2.5 w-3/5 rounded-full" />
            </span>
          ) : (
            bio && (
              <p
                dir="auto"
                className="mt-1.5 line-clamp-3 text-14 text-pretty wrap-anywhere text-ink-2"
              >
                {bio}
              </p>
            )
          )
        }
      </Glide>
    </>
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

/** Without those who are beside the page already. */
function WhoToFollow({ except }: { except: (string | undefined)[] }) {
  const { data: suggested } = useSuspenseQuery(suggestedQuery);
  const people = suggested.filter(({ handle }) => !except.includes(handle)).slice(0, FEW);
  if (people.length === 0) return null;
  return (
    // The page can have a longer list of them.
    <Section title="Who to follow" className="group-has-data-suggestions/page:hidden">
      <ul>
        {people.map((person) => (
          <li key={person.id} className="py-2">
            <PersonLine person={person} action={<FollowButton person={person} />} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

const PersonLine = ({ person, action }: { person: Person; action: ReactNode }) => (
  <div className="flex h-9 items-center gap-3">
    <PersonAvatar person={person} size={32} />
    <span className="min-w-0 grow">
      <PersonName person={person} className="block text-14/4.5! font-medium!" />
      <span className="block truncate text-13/4 text-ink-3">@{person.handle}</span>
    </span>
    {action}
  </div>
);

function Trends() {
  const { data: trends } = useSuspenseQuery(trendsQuery);
  if (trends.length === 0) return null;
  return (
    <Section title="Popular this week">
      <ul>
        {trends.slice(0, FEW).map(({ tag, posts }) => (
          <li key={tag}>
            <Link
              to="/search"
              search={{ q: `#${tag}` }}
              className="press group/trend -mx-2 flex items-baseline gap-4 rounded-lg px-2 py-2 hover:bg-fill active:scale-100!"
            >
              <span className="min-w-0 grow truncate text-14 text-ink-2 hover-fade group-hover/trend:text-ink group-hover/trend:duration-0">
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

/** Ends the column on the same line as your account on the other side. What has no room goes above. */
function Footer() {
  const { person } = useMe();
  const { setShortcutsOpen } = useCompose();
  return (
    <footer className="mt-auto flex shrink-0 flex-wrap-reverse items-center gap-x-5 gap-y-2 py-4.25">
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
      <span className="flex gap-5 empty:hidden">
        <SitePages className={quietLink} />
      </span>
    </footer>
  );
}
