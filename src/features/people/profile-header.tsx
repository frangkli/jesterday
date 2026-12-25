import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type RefObject, useEffect, useRef, useState } from "react";

import { PostText } from "#/features/feed/post-text.tsx";
import { formatMonth } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { scrollBehavior, settle } from "#/lib/motion.ts";
import { isApart, useMute, usePendingPerson } from "#/lib/people.ts";
import { profileQuery } from "#/lib/queries.ts";
import type { Profile } from "#/shared/contract.ts";
import { displayUrl } from "#/shared/text.ts";
import { AccountButton } from "#/shell/account-button.tsx";
import { BackButton, PageHeader } from "#/shell/page-header.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { Button, IconButton } from "#/ui/button.tsx";
import { Count, formatCount } from "#/ui/count.tsx";
import { SettingsIcon } from "#/ui/icons.tsx";
import { Tabs } from "#/ui/tabs.tsx";
import { Day } from "#/ui/time.tsx";

import { BellButton } from "./bell-button.tsx";
import { EditProfileButton } from "./edit-profile-button.tsx";
import { FollowButton } from "./follow-button.tsx";
import { FollowsYou } from "./follows-you.tsx";
import { KnownFollowers } from "./known-followers.tsx";
import { NewOnProfile } from "./new-on-profile.tsx";
import { PersonMenuButton } from "./person-menu.tsx";
import { ProfilePhoto } from "./profile-photo.tsx";

const TABS = [
  { value: "posts", label: "Posts", to: "/$handle" },
  { value: "replies", label: "Replies", to: "/$handle/replies" },
  { value: "reposts", label: "Reposts", to: "/$handle/reposts" },
  { value: "media", label: "Media", to: "/$handle/media" },
  { value: "likes", label: "Likes", to: "/$handle/likes" },
] as const;

/** Where things are, also while a profile is on its way. */
export const placeOf = {
  banner:
    "mt-4 aspect-3/1 w-full rounded-xl max-tablet:-mx-4 max-tablet:mt-0 max-tablet:w-[calc(100%+32px)] max-tablet:rounded-none",
  who: "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 pt-5 max-tablet:grid-cols-[1fr_auto] max-tablet:pt-4",
  name: "min-w-0 max-tablet:order-1 max-tablet:col-span-2 max-tablet:mt-3",
};

const numberLink = "hit rounded-[3px] decoration-ink/30 underline-offset-2 hover:underline";

const toTop = () => scrollTo({ top: 0, behavior: scrollBehavior() });

/** Who someone is, and the tabs of what they did. */
export function ProfileHeader({ handle }: { handle: string }) {
  const { data } = useSuspenseQuery(profileQuery(handle));
  const profile = usePendingPerson(data);
  const { person: me } = useMe();
  const isMine = profile.id === me?.id;
  const who = useRef<HTMLDivElement>(null);
  const isPast = useIsPast(who);
  const { name, photo, banner, relation } = profile;
  const face = <Avatar person={{ name, avatar: photo }} size={80} />;
  return (
    <>
      <Bar profile={profile} isMine={isMine} isPast={isPast} />
      <div className="max-tablet:px-4">
        {banner && (
          <ProfilePhoto
            src={banner}
            label={`Banner of ${name}`}
            shape="wide"
            className={placeOf.banner}
          >
            <span className="photo-edge relative block size-full rounded-[inherit] bg-fill">
              <img
                src={banner}
                alt=""
                className="size-full rounded-[inherit] object-cover dark:brightness-92"
              />
            </span>
          </ProfilePhoto>
        )}
        <div ref={who} className={placeOf.who}>
          {photo ? (
            <ProfilePhoto
              src={photo}
              label={`Photo of ${name}`}
              shape="round"
              className="press justify-self-start rounded-full"
            >
              {face}
            </ProfilePhoto>
          ) : (
            face
          )}
          <div className={placeOf.name}>
            <Name>{name}</Name>
            <p className="flex items-center gap-2 text-15 text-ink-3">
              @{handle}
              {relation?.followsYou && <FollowsYou />}
            </p>
          </div>
          <div className="-mr-2 flex items-center gap-1">
            {isMine ? (
              <EditProfileButton />
            ) : (
              <>
                {/* Before the button that brings it, so that one stays where it is. */}
                <BellButton person={profile} />
                <FollowButton person={profile} />
              </>
            )}
            <PersonMenuButton person={profile} />
          </div>
        </div>
        {!isApart(profile) && <About profile={profile} />}
      </div>
      {!isApart(profile) && <ProfileTabs profile={profile} isMine={isMine} />}
    </>
  );
}

export const Name = ({ children }: { children: string }) => (
  <h1 dir="auto" className="line-clamp-2 text-22 font-strong wrap-anywhere max-[359px]:text-18">
    {children}
  </h1>
);

/** Whether something has gone up behind the bar at the top. */
function useIsPast(element: RefObject<HTMLElement | null>) {
  const [isPast, setPast] = useState(false);
  useEffect(() => {
    if (!element.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries.at(-1);
        setPast(last !== undefined && !last.isIntersecting && last.boundingClientRect.top < 0);
      },
      { rootMargin: "-60px 0px 0px" },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return isPast;
}

interface BarProps {
  profile: Profile;
  isMine: boolean;
  isPast: boolean;
}

/** What it says makes way for who it is about, once their name has scrolled out of sight. */
function Bar({ profile, isMine, isPast }: BarProps) {
  const { name, posts } = profile;
  return (
    <PageHeader>
      {!isMine && <BackButton />}
      <div className="grid min-w-0 grow items-center *:col-start-1 *:row-start-1">
        <AnimatePresence initial={false}>
          {isPast ? (
            <m.div
              key="person"
              className="flex min-w-0 items-center justify-between gap-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10, transition: { y: settle, opacity: { duration: 0.1 } } }}
              transition={settle}
            >
              <button
                type="button"
                aria-label={`${name}. Back to the top`}
                onClick={toTop}
                className="hit flex min-w-0 items-center gap-2.5 rounded-md text-left"
              >
                <Avatar person={profile} size={28} />
                <span dir="auto" className="truncate text-15 font-strong">
                  {name}
                </span>
                {posts > 0 && (
                  <span className="shrink-0 text-13 text-ink-3 tabular-nums max-[359px]:hidden">
                    {formatCount(posts)} {posts === 1 ? "post" : "posts"}
                  </span>
                )}
              </button>
              {!isMine && <FollowButton person={profile} />}
            </m.div>
          ) : (
            <m.p
              key="title"
              className="text-15 font-strong"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10, transition: { y: settle, opacity: { duration: 0.1 } } }}
              transition={settle}
            >
              Profile
            </m.p>
          )}
        </AnimatePresence>
      </div>
      {isMine && (
        // On a phone there is no navigation at the side to hold it.
        <span className="tablet:hidden">
          <AccountButton>
            <IconButton label="Your account" className="-mr-2">
              <SettingsIcon className="size-4.5" />
            </IconButton>
          </AccountButton>
        </span>
      )}
    </PageHeader>
  );
}

function About({ profile }: { profile: Profile }) {
  const { handle, bio, location, website, joinedAt, known, waiting, relation } = profile;
  const { posts, followers, following } = profile;
  return (
    <>
      {bio && <PostText className="mt-4">{bio}</PostText>}
      <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-14 text-ink-3">
        {(location || website) && (
          <span className="flex min-w-0 flex-wrap gap-x-4">
            {location && <bdi className="wrap-anywhere">{location}</bdi>}
            {website && (
              <a
                href={website}
                target="_blank"
                rel="noreferrer nofollow ugc me"
                className="rounded-[3px] wrap-anywhere text-ink-2 underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
              >
                {displayUrl(website)}
              </a>
            )}
          </span>
        )}
        <span className="ml-auto">
          Joined <Day at={joinedAt} format={formatMonth} />
        </span>
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 text-14 text-ink-3">
        <Link to="/$handle/following" params={{ handle }} className={numberLink}>
          <span className="font-medium text-ink tabular-nums">{formatCount(following)}</span>{" "}
          following
        </Link>
        <Link to="/$handle/followers" params={{ handle }} className={numberLink}>
          <Count value={followers} className="font-medium text-ink" />{" "}
          {followers === 1 ? "follower" : "followers"}
        </Link>
        <span>
          <Count value={posts} className="font-medium text-ink" /> {posts === 1 ? "post" : "posts"}
        </span>
        {waiting && waiting.count > 0 && (
          <Link to="/scheduled" className={numberLink}>
            <Count value={waiting.count} className="font-medium text-ink" /> scheduled
          </Link>
        )}
      </p>
      {known.total > 0 && <KnownFollowers handle={handle} known={known} />}
      {relation?.muting && <Muted profile={profile} />}
    </>
  );
}

function Muted({ profile }: { profile: Profile }) {
  const mute = useMute();
  return (
    <p className="mt-3 flex items-center justify-between gap-4 rounded-lg bg-fill py-1.5 pr-1.5 pl-3 text-14 text-ink-2">
      You muted them, so their posts stay out of your feeds.
      <Button size={32} variant="quiet" onClick={() => mute(profile, false)}>
        Unmute
      </Button>
    </p>
  );
}

/** Stays below the bar, and covers its line, so the two are one. */
function ProfileTabs({ profile, isMine }: { profile: Profile; isMine: boolean }) {
  const { handle } = profile;
  const { pathname } = useLocation();
  const tab = TABS.find(({ to }) => pathname === to.replace("$handle", handle)) ?? TABS[0];
  return (
    <div
      data-profile-tabs
      className="sticky top-[calc(52px+env(safe-area-inset-top))] z-20 -mx-3 mt-2 bg-page px-3 before:absolute before:inset-x-3 before:-top-0.5 before:h-0.75 before:bg-page max-tablet:mx-0 max-tablet:px-4 max-tablet:before:inset-x-4"
    >
      <Tabs
        value={tab.value}
        tabs={TABS.filter(({ value }) => value !== "likes" || isMine).map(
          ({ value, label, to }) => ({
            value,
            label,
            link: (
              <Link
                to={to}
                params={{ handle }}
                replace
                resetScroll={false}
                onClick={value === tab.value ? toTop : undefined}
              />
            ),
          }),
        )}
        className="[scrollbar-width:none] overflow-x-auto overflow-y-hidden border-b border-line max-[359px]:gap-4!"
      />
      {/* Your own posts come in by themselves. */}
      {tab.value === "posts" && !isMine && <NewOnProfile profile={profile} />}
    </div>
  );
}
