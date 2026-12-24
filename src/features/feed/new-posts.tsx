import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import { api, orpc } from "#/lib/api.ts";
import { scrollBehavior, settle } from "#/lib/motion.ts";
import { feedQuery } from "#/lib/queries.ts";
import type { FeedPage, Person } from "#/shared/contract.ts";
import { AvatarStack } from "#/ui/avatar.tsx";
import { toast } from "#/ui/toast.ts";

/** Further down than this, going to the top is a jump and not a ride. */
const RIDE = 2;

/** Goes to the top of a feed and fetches it again. Posts that stay are not drawn again, new ones open. */
export function useRefreshFeed() {
  const client = useQueryClient();
  return (name: string) => refresh(client, name);
}

async function refresh(client: QueryClient, name: string) {
  try {
    const first = await api.feeds.list({ name });
    const far = scrollY > innerHeight * RIDE;
    scrollTo({ top: 0, behavior: far ? "instant" : scrollBehavior() });
    client.setQueryData<InfiniteData<FeedPage, string | undefined>>(feedQuery(name).queryKey, {
      pages: [first],
      pageParams: [undefined],
    });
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

export function NewPosts({ feed }: { feed: string }) {
  const refreshFeed = useRefreshFeed();
  const { count, people } = useNewPosts(feed);
  return (
    <NewButton
      count={count}
      people={people}
      what={count === 1 ? "post" : "posts"}
      onPress={() => void refreshFeed(feed)}
    />
  );
}

interface NewButtonProps {
  count: number;
  people: Person[];
  /** "posts", unless the page is about nothing else. */
  what?: string;
  onPress: () => void;
}

/** Arrives beside the tabs, where it covers nothing and moves nothing. */
export function NewButton({ count, people, what, onPress }: NewButtonProps) {
  return (
    <span role="status" className="-mr-2 ml-auto shrink-0">
      <AnimatePresence>
        {count > 0 && (
          <m.button
            type="button"
            onClick={onPress}
            className="press hit flex h-8 items-center gap-2 rounded-lg px-2 text-14 font-medium select-none hover:bg-fill max-tablet:h-11"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={settle}
          >
            <AvatarStack people={people.slice(0, 3)} />
            <span>
              {count} new
              {what && <span className="max-[380px]:hidden"> {what}</span>}
            </span>
          </m.button>
        )}
      </AnimatePresence>
    </span>
  );
}
