import {
  type QueryClient,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { api, orpc } from "#/lib/api.ts";
import { scrollBehavior, settle } from "#/lib/motion.ts";
import { feedQuery, startAgain } from "#/lib/queries.ts";
import { toast } from "#/lib/toast.ts";
import type { Person } from "#/shared/contract.ts";
import { AvatarStack } from "#/ui/avatar.tsx";
import { Glide } from "#/ui/glide.tsx";

import { drawTop } from "./rows.tsx";

/** Further down than this, going to the top is a jump and not a ride. */
const RIDE = 2;

/** Goes to the top of a feed and fetches it again. Posts that stay are not drawn again, new ones open. */
export function useRefreshFeed() {
  const client = useQueryClient();
  return (name: string) => refresh(client, name);
}

/** For when something new is about to open there. */
export function goToTop() {
  if (scrollY === 0) return;
  // New posts open on the way. The browser would keep what was being read in its place, and stop short.
  const { style } = document.documentElement;
  style.setProperty("overflow-anchor", "none");
  addEventListener("scrollend", () => style.removeProperty("overflow-anchor"), { once: true });
  const isFar = scrollY > innerHeight * RIDE;
  drawTop();
  scrollTo({ top: 0, behavior: isFar ? "instant" : scrollBehavior() });
}

async function refresh(client: QueryClient, name: string) {
  const query = feedQuery(name);
  const since = client.getQueryData(query.queryKey)?.pages[0]?.asOf;
  try {
    const first = await api.feeds.list({ name, since });
    goToTop();
    await startAgain(client, query, first);
  } catch {
    toast("The feed didn’t load. Check your connection.", undefined, "note");
  }
}

/** What has gone out since a feed was fetched. Live events make this ask again, see live.ts. */
function useNewPosts(name: string) {
  const { data: asOf } = useInfiniteQuery({
    ...feedQuery(name),
    enabled: false,
    select: ({ pages: [first] }) => first?.asOf,
  });
  const { data } = useQuery({
    ...orpc.feeds.fresh.queryOptions({ input: { name, since: asOf ?? "" } }),
    enabled: asOf !== undefined,
    // Nothing is new in the first moments after the feed itself.
    initialData: { count: 0, people: [] },
    initialDataUpdatedAt: asOf ? Date.parse(asOf) : 0,
  });
  return data;
}

/** These buttons go once they were pressed. The keyboard then goes on to the first of the new ones. */
function passOnFocus(button: HTMLElement) {
  if (document.activeElement !== button) return;
  const focusVisible = button.matches(":focus-visible");
  const look = () => {
    if (document.activeElement === button) requestAnimationFrame(look);
    else if (document.activeElement === document.body)
      document
        .querySelector<HTMLElement>("main [data-row]")
        ?.focus({ preventScroll: true, focusVisible });
  };
  look();
}

/** "3 new posts", with who wrote them. The server stops counting at a hundred. */
function NewWords({ count, people, what }: Omit<NewButtonProps, "onPress">) {
  return (
    <>
      <AvatarStack people={people.slice(0, 3)} />
      <span className="tabular-nums">
        {count < 100 ? count : "99+"} new{what && ` ${what}`}
      </span>
    </>
  );
}

/**
 * New posts never push what someone is reading. At the top of the feed they wait in a row above the
 * first post, and further down behind a button that floats there, in `NewPostsButton`.
 */
export function NewPostsRow({ feed, onAway }: { feed: string; onAway: (isAway: boolean) => void }) {
  const { count, people } = useNewPosts(feed);
  const { isRefreshing, refresh: show } = useShowNew(feed);
  const place = useRef<HTMLDivElement>(null);
  const [isAway, setAway] = useState(false);
  const onMove = useEffectEvent((next: boolean) => {
    setAway(next);
    onAway(next);
  });
  useEffect(() => {
    if (!place.current) return;
    // Out of sight is anywhere above the lower edge of the header.
    const observer = new IntersectionObserver(
      (entries) => onMove(entries.at(-1)?.isIntersecting === false),
      { rootMargin: "-51px 0px 100% 0px" },
    );
    observer.observe(place.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={place} role="status" className="-mx-3 max-tablet:mx-0">
      <Glide value={{ kind: count > 0 && !isAway ? "new" : "nothing", count, people }}>
        {(shown) =>
          shown.kind === "new" && (
            <button
              type="button"
              data-show-new
              // Not `disabled`, which would take the keyboard off it.
              aria-disabled={isRefreshing}
              onClick={({ currentTarget }) => {
                passOnFocus(currentTarget);
                show();
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-14 font-medium text-ink hover-fade select-none hover:bg-fill aria-disabled:text-ink-3 max-tablet:rounded-none"
            >
              <NewWords
                count={shown.count}
                people={shown.people}
                what={shown.count === 1 ? "post" : "posts"}
              />
            </button>
          )
        }
      </Glide>
    </div>
  );
}

/** For in the header, while the row above the feed is out of sight. */
export function NewPostsButton({ feed, isAway }: { feed: string; isAway: boolean }) {
  const { count, people } = useNewPosts(feed);
  const { refresh: show } = useShowNew(feed);
  return (
    <NewButton
      count={isAway ? count : 0}
      people={people}
      what={count === 1 ? "post" : "posts"}
      onPress={show}
    />
  );
}

function useShowNew(feed: string) {
  const refreshFeed = useRefreshFeed();
  const [isRefreshing, setRefreshing] = useState(false);
  return {
    isRefreshing,
    refresh: () => {
      if (isRefreshing) return;
      setRefreshing(true);
      void refreshFeed(feed).then(() => setRefreshing(false));
    },
  };
}

interface NewButtonProps {
  count: number;
  people: Person[];
  /** "posts", unless the page is about nothing else. */
  what?: string;
  onPress: () => void;
}

/** Floats under the header it is in, over whatever someone is reading. */
export function NewButton({ onPress, ...words }: NewButtonProps) {
  return (
    <span
      role="status"
      className="pointer-events-none absolute inset-x-0 top-[calc(100%+10px)] flex justify-center"
    >
      <AnimatePresence>
        {words.count > 0 && (
          <m.button
            type="button"
            data-show-new
            onClick={({ currentTarget }) => {
              passOnFocus(currentTarget);
              onPress();
            }}
            className="press hit pointer-events-auto flex h-9 items-center gap-2 rounded-full bg-floating pr-3.5 pl-2 text-14 font-medium shadow-floating select-none hover:bg-[color-mix(in_srgb,var(--floating),var(--ink)_4%)] max-tablet:pr-4 max-tablet:pl-3 touch:h-11"
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }}
            transition={settle}
          >
            <NewWords {...words} />
          </m.button>
        )}
      </AnimatePresence>
    </span>
  );
}
