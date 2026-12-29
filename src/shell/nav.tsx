import { Link, linkOptions, useLocation } from "@tanstack/react-router";
import type { ComponentType, SVGProps } from "react";

import { useLanded } from "#/features/composer/fly.ts";
import { useRefreshFeed } from "#/features/feed/new-posts.tsx";
import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";
import { useCompose } from "#/state/compose.tsx";
import { useLastFeed } from "#/state/homes.ts";
import { useWaitingCount } from "#/state/scheduled.ts";
import { AccountButton } from "#/ui/account-button.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { Count } from "#/ui/count.tsx";
import {
  BellIcon,
  BookmarkIcon,
  CalendarIcon,
  ChevronsIcon,
  HomeIcon,
  PersonIcon,
  PlusIcon,
  SearchIcon,
} from "#/ui/icons.tsx";
import { Mark, Wordmark } from "#/ui/logo.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { SignInLink } from "./sign-in-link.tsx";

type Icon = ComponentType<SVGProps<SVGSVGElement> & { filled?: boolean }>;

const place = <Where,>(label: string, link: Where, icon: Icon, count = 0) => ({
  label,
  link,
  icon,
  count,
});

/** The places you can always go to, with what is waiting there. */
export function useDestinations() {
  const { person, unread } = useMe();
  const scheduled = useLanded(useWaitingCount());
  const { pathname, search: here } = useLocation();
  const last = useLastFeed();
  const feed = pathname === "/" ? here.feed : last;
  const home = place("Home", linkOptions({ to: "/", search: { feed } }), HomeIcon);
  const search = place("Search", linkOptions({ to: "/search" }), SearchIcon);
  if (!person) return [home, search];
  const { handle } = person;
  return [
    home,
    search,
    place("Notifications", linkOptions({ to: "/notifications" }), BellIcon, unread),
    place("Scheduled", linkOptions({ to: "/scheduled" }), CalendarIcon, scheduled),
    place("Saved", linkOptions({ to: "/saved" }), BookmarkIcon),
    place("Profile", linkOptions({ to: "/$handle", params: { handle } }), PersonIcon),
  ];
}

type Destination = ReturnType<typeof useDestinations>[number];

/** Whether we are there, or on a page that belongs to it. Your posts don't belong to your profile. */
export function useIsCurrent() {
  const { pathname } = useLocation();
  return ({ link }: Destination) => {
    const path = "params" in link ? `/${link.params.handle}` : link.to;
    if (path === "/" || pathname.includes("/post/")) return pathname === path;
    return pathname === path || pathname.startsWith(`${path}/`);
  };
}

/** Pressing Home when you are there goes to the top and brings what is new. */
export function useHomeClick() {
  const refreshFeed = useRefreshFeed();
  const { pathname, search } = useLocation();
  return ({ label }: Destination) =>
    label === "Home" && pathname === "/"
      ? () => void refreshFeed(search.feed ?? "for-you")
      : undefined;
}

/** Sits on the bell's shoulder. A ring in the colour behind it keeps the two apart. */
export function UnreadDot({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "absolute top-2.25 left-[calc(50%+--spacing(0.5))] size-2 rounded-full bg-liked shadow-[0_0_0_2px_var(--behind,var(--page))]",
        className,
      )}
    />
  );
}

/** Words and icons when there is room, icons alone when there isn't. */
export function Nav() {
  const compose = useCompose();
  const { person } = useMe();
  const isCurrent = useIsCurrent();
  const onHome = useHomeClick();

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 -mx-3.25 flex h-dvh [scrollbar-width:none] flex-col overflow-y-auto px-3.25 pb-4 *:shrink-0 max-wide:mx-0 max-wide:items-center max-wide:px-0 max-tablet:hidden"
    >
      <Link
        to="/"
        aria-label="jesterday, home"
        className="press flex h-13 items-center self-start rounded-md select-none max-wide:w-10 max-wide:justify-center max-wide:self-center"
      >
        <Wordmark className="mt-1 h-5.75 w-auto max-wide:hidden" />
        <Mark className="wide:hidden" />
      </Link>

      <ul className="mt-5 flex flex-col gap-0.5">
        {useDestinations().map((destination) => {
          const { label, link, icon: Icon, count } = destination;
          const current = isCurrent(destination);
          return (
            <li key={label}>
              {/* The label moves into a tooltip when only the icon is left. */}
              <Tooltip
                label={count > 0 ? `${label}, ${count}` : label}
                side="right"
                className="wide:hidden"
              >
                <Link
                  {...link}
                  aria-current={current ? "page" : undefined}
                  onClick={onHome(destination)}
                  className={cn(
                    "press group/nav relative -mr-2.5 -ml-3.25 flex h-10 items-center gap-3 rounded-lg px-2.5 text-15 select-none hover:bg-fill max-wide:mx-0 max-wide:w-10",
                    current ? "font-medium text-ink" : "text-ink-2 hover:text-ink",
                  )}
                >
                  <Icon filled={current} className="shrink-0" />
                  <span className="max-wide:sr-only">{label}</span>
                  {count > 0 && (
                    <Count
                      value={count}
                      className={cn(
                        "ml-auto text-13 max-wide:hidden",
                        label === "Notifications" ? "font-medium text-ink" : "text-ink-3",
                      )}
                    />
                  )}
                  {label === "Notifications" && count > 0 && <UnreadDot className="wide:hidden" />}
                </Link>
              </Tooltip>
            </li>
          );
        })}
      </ul>

      {person ? (
        <>
          <Tooltip label="New post" shortcut="N" side="right">
            <button
              type="button"
              onClick={() => compose.open()}
              aria-label="New post"
              className="press hit mt-5 flex h-9 items-center justify-center rounded-lg bg-solid text-14 font-medium text-on-solid shadow-solid select-none hover:bg-solid-hover max-wide:size-10"
            >
              <PlusIcon className="wide:hidden" />
              <span className="max-wide:hidden">New post</span>
            </button>
          </Tooltip>
          <AccountButton>
            <button
              type="button"
              aria-label={`${person.name} @${person.handle}, your account`}
              className="press -mx-2 mt-auto flex h-13 items-center gap-2.5 rounded-[10px] px-2 text-left select-none hover:bg-fill data-popup-open:bg-fill max-wide:mx-0"
            >
              <Avatar person={person} size={32} />
              <span className="min-w-0 grow leading-tight max-wide:hidden">
                <span className="block truncate text-14 font-medium">{person.name}</span>
                <span className="block truncate text-13 text-ink-3">@{person.handle}</span>
              </span>
              <ChevronsIcon className="shrink-0 text-ink-3 max-wide:hidden" />
            </button>
          </AccountButton>
        </>
      ) : (
        <Tooltip label="Sign in" side="right" className="wide:hidden">
          <SignInLink className="press hit mt-5 flex h-9 items-center justify-center rounded-lg bg-solid text-14 font-medium text-on-solid shadow-solid select-none hover:bg-solid-hover max-wide:size-10">
            <PersonIcon className="wide:hidden" />
            <span className="max-wide:sr-only">Sign in</span>
          </SignInLink>
        </Tooltip>
      )}
    </nav>
  );
}
