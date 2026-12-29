import {
  type DataTag,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
  replaceEqualDeep,
} from "@tanstack/react-query";

import { orpc } from "./api.ts";

/** What pages ask the server for. A route's loader and its components use the same one. */

const isPages = (data: unknown): data is InfiniteData<unknown, string | undefined> =>
  typeof data === "object" && data !== null && "pages" in data && Array.isArray(data.pages);

/**
 * Query puts the next page behind the ones there were when it started to fetch it. What happened to
 * those in the meantime, such as a like or a post that was put away, would be undone by that.
 */
function keepChanges(before: unknown, after: unknown): unknown {
  // Also called with what a component selects from a list.
  if (isPages(before) && isPages(after) && after.pages.length === before.pages.length + 1)
    return { ...after, pages: [...before.pages, ...after.pages.slice(-1)] };
  return replaceEqualDeep(before, after);
}

/** For every list that comes in pages. */
export const pages = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: ({ next }: { next: string | null }) => next ?? undefined,
  structuralSharing: keepChanges,
};

/** Starts a list that comes in pages again, with what is its first page by now. */
export async function startAgain<Page>(
  client: QueryClient,
  { queryKey }: { queryKey: DataTag<QueryKey, InfiniteData<Page, string | undefined>, Error> },
  first: Page,
) {
  // A page that is still on its way would bring the old ones back.
  await client.cancelQueries({ queryKey });
  client.setQueryData(queryKey, { pages: [first], pageParams: [undefined] });
}

/**
 * `for-you`, `following`, or `list:` and an id. Never fetched again by itself, because that would
 * move what someone is reading. New posts wait behind a button, see `useNewPosts`.
 */
export const feedQuery = (name: string) =>
  orpc.feeds.list.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ name, cursor }),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const postQuery = (id: string) => orpc.posts.get.queryOptions({ input: { id } });

export type ReplySort = "relevant" | "recent" | "likes";
export const repliesQuery = (id: string, sort: ReplySort) =>
  orpc.posts.replies.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ id, sort, cursor }),
  });

/** The ones that whoever started the conversation hid. */
export const hiddenRepliesQuery = (id: string) =>
  orpc.posts.replies.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({
      id,
      sort: "recent" as const,
      only: "hidden" as const,
      cursor,
    }),
  });

export const quotesQuery = (id: string) =>
  orpc.posts.quotes.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ id, cursor }),
  });

export const postPeopleQuery = (id: string, what: "likes" | "reposts") =>
  orpc.posts.people.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ id, what, cursor }),
  });

export const savedQuery = orpc.posts.saved.infiniteOptions({
  ...pages,
  input: (cursor: string | undefined) => ({ cursor }),
});

export const scheduledQuery = orpc.scheduled.list.queryOptions();
export const draftsQuery = orpc.drafts.list.queryOptions();
/** The preview of a page, while someone writes. */
export const linkQuery = (url: string) =>
  orpc.media.link.queryOptions({ input: { url }, staleTime: Number.POSITIVE_INFINITY });

export const profileQuery = (handle: string) => orpc.people.get.queryOptions({ input: { handle } });

export type ProfileTab = "posts" | "replies" | "reposts" | "media" | "likes";
export const personFeedQuery = (handle: string, tab: ProfileTab) =>
  orpc.people.feed.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ handle, tab, cursor }),
  });

export type Connection = "followers" | "following" | "known";
export const connectionsQuery = (handle: string, what: Connection) =>
  orpc.people.connections.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ handle, what, cursor }),
  });

/** Stays as it is while someone goes down the list, or people would vanish as they are followed. */
export const suggestedQuery = orpc.people.suggested.queryOptions({ staleTime: 10 * 60_000 });

export const searchPostsQuery = (q: string, sort: "top" | "latest" | "media") =>
  orpc.search.posts.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ q, sort, cursor }),
  });

export const searchPeopleQuery = (q: string) =>
  orpc.search.people.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ q, cursor }),
  });

/** People who are really called that, for above the posts. */
export const calledQuery = (name: string) =>
  orpc.search.people.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ q: name, match: "exact" as const, cursor }),
  });

/**
 * Lists that leave out what the reader hid and whom they muted, as the server does. What they put
 * away while reading one of these goes from it at once.
 */
export const selectiveKeys = [
  orpc.feeds.list.key(),
  orpc.search.posts.key(),
  orpc.posts.quotes.key(),
] as const;
export const isSelective = ([path]: readonly unknown[]) =>
  selectiveKeys.some(([other]) => Array.isArray(path) && path.join() === other.join());

export const trendsQuery = orpc.search.trends.queryOptions({ staleTime: 10 * 60_000 });

/** Fetched again when it is opened. While it is, new ones wait behind a button. */
export const notificationsQuery = (tab: "all" | "mentions") =>
  orpc.notifications.list.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ tab, cursor }),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

export const listsQuery = orpc.lists.all.queryOptions({ input: {} });
/** Your lists, each with whether this person is in it. */
export const listsWithQuery = (personId: string) =>
  orpc.lists.all.queryOptions({ input: { personId } });
/** Those that other people put you in. */
export const joinedListsQuery = orpc.lists.joined.queryOptions();
export const listQuery = (id: string) => orpc.lists.get.queryOptions({ input: { id } });
export const listPeopleQuery = (id: string, what: "members" | "followers") =>
  orpc.lists.people.infiniteOptions({
    ...pages,
    input: (cursor: string | undefined) => ({ id, what, cursor }),
  });

export const mutedQuery = orpc.me.muted.infiniteOptions({
  ...pages,
  input: (cursor: string | undefined) => ({ cursor }),
});
export const blockedQuery = orpc.me.blocked.infiniteOptions({
  ...pages,
  input: (cursor: string | undefined) => ({ cursor }),
});
export const mutedWordsQuery = orpc.me.words.queryOptions();
