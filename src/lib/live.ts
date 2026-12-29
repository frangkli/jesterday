import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import { watchLive } from "#/shared/client.ts";
import type { LiveEvent } from "#/shared/contract.ts";

import { api, orpc } from "./api.ts";
import { changeName, changePost, markDeleted, markRepostDeleted } from "./cache.ts";
import { askAgain } from "./changes.ts";
import { readMe, refreshMe } from "./me.ts";
import { refreshOwn } from "./posts.ts";
import { postQuery, profileQuery } from "./queries.ts";

/** A tab in the background lets go of its connection after this long. */
const PATIENCE_MS = 60_000;
/** However much goes out at once, we ask for new posts this often at most. */
const FRESH_MS = 4_000;

/** Until then everything on the page is as new as it gets, and nothing is asked for again. */
const NEW_PAGE_MS = 5_000;

/**
 * Runs once within `ms` after a call, at a moment left to chance, and then at most every `ms`. What
 * goes out reaches every open page at once, and the server could not answer them all at once.
 */
function spread(run: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = -Infinity;
  const start = () => {
    const wait = Math.max(last + ms - performance.now(), Math.random() * ms);
    timer ??= setTimeout(() => {
      timer = undefined;
      last = performance.now();
      run();
    }, wait);
  };
  return { start, stop: () => clearTimeout(timer) };
}

/** Lists the reader may be in the middle of are never fetched again. They ask what is new instead. */
const LISTS = new Set(
  [orpc.feeds.list.key(), orpc.notifications.list.key()].map(([path]) => path.join()),
);

function catchUp(client: QueryClient) {
  void client.invalidateQueries({
    predicate: ({ queryKey: [path] }) => Array.isArray(path) && !LISTS.has(path.join()),
  });
}

/** Your own repost went out. Nobody else has it in what they were sent. */
const markRepostLive = (client: QueryClient, id: string, repostOf: string) =>
  changePost(client, repostOf, (post) => {
    const { repost } = post.mine;
    return repost?.id === id
      ? { ...post, mine: { ...post.mine, repost: { ...repost, live: true } } }
      : post;
  });

/** You have another name, handle or photo, perhaps from another tab. */
async function takeInProfile(client: QueryClient) {
  await refreshMe(client);
  const me = readMe(client)?.person;
  if (!me) return;
  changeName(client, me);
  void client.invalidateQueries({ queryKey: profileQuery(me.handle).queryKey });
}

function takeIn(client: QueryClient, event: LiveEvent, askFresh: () => void) {
  const { kind, id, repostOf, authorId, dueAt } = event;
  const me = readMe(client)?.person;
  switch (kind) {
    case "resync":
      catchUp(client);
      break;
    case "published":
      askFresh();
      if (!id) break;
      if (me && authorId === me.id)
        void client.invalidateQueries({
          queryKey: orpc.people.feed.key({ input: { handle: me.handle } }),
        });
      if (repostOf) markRepostLive(client, id, repostOf);
      // Its author may have it open, and from now on people can answer.
      else void client.invalidateQueries({ queryKey: postQuery(id).queryKey });
      break;
    case "deleted":
      if (!id) break;
      if (me && authorId === me.id) void refreshOwn(client);
      if (repostOf && authorId && dueAt)
        markRepostDeleted(client, { id, repostOf, authorId, dueAt });
      else markDeleted(client, id);
      break;
    case "counts":
      for (const post of event.posts ?? [])
        changePost(client, post.id, (cached) => ({
          ...cached,
          counts: { ...cached.counts, ...post.counts },
        }));
      break;
    case "reply":
      void client.invalidateQueries({
        queryKey: orpc.posts.replies.key({ input: { id: event.parentId } }),
      });
      break;
    case "inbox":
      void refreshMe(client);
      void client.invalidateQueries({ queryKey: orpc.notifications.fresh.key() });
      // Opened later, it is fetched again. While someone reads it, new ones wait, see `NewNotices`.
      void client.invalidateQueries({
        queryKey: orpc.notifications.list.key(),
        refetchType: "none",
      });
      break;
    case "scheduled":
      void refreshOwn(client);
      break;
    case "mine":
      if (id)
        changePost(client, id, (post) => ({ ...post, mine: { ...post.mine, ...event.mine } }));
      askAgain(client);
      break;
    case "profile":
      void takeInProfile(client);
      break;
  }
}

const listeners = new Set<(event: LiveEvent) => void>();

/** Hears what the server says, once the cache has taken it in. */
export function useLiveEvent(listener: (event: LiveEvent) => void) {
  const hear = useEffectEvent(listener);
  useEffect(() => {
    const one = (event: LiveEvent) => hear(event);
    listeners.add(one);
    return () => void listeners.delete(one);
  }, []);
}

/** Keeps everything on the page current. Mount once. */
export function useLiveUpdates() {
  const client = useQueryClient();
  useEffect(() => {
    const fresh = spread(
      () => void client.invalidateQueries({ queryKey: orpc.feeds.fresh.key() }),
      FRESH_MS,
    );
    let connection: AbortController | undefined;
    let patience: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      connection = new AbortController();
      void watchLive(
        api,
        (event) => {
          if (event.kind === "resync" && performance.now() < NEW_PAGE_MS) {
            // What went out or arrived between then and now was never said to this page.
            fresh.start();
            if (readMe(client)?.person) takeIn(client, { kind: "inbox" }, fresh.start);
            return;
          }
          takeIn(client, event, fresh.start);
          for (const listener of listeners) listener(event);
        },
        connection.signal,
      );
    };
    const onVisibility = () => {
      clearTimeout(patience);
      if (!document.hidden) {
        if (!connection) connect();
        return;
      }
      patience = setTimeout(() => {
        connection?.abort();
        connection = undefined;
      }, PATIENCE_MS);
    };

    /** By then it may wait half a minute before it tries again. */
    const onOnline = () => {
      if (!connection) return;
      connection.abort();
      connect();
    };

    if (!document.hidden) connect();
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("online", onOnline);
      clearTimeout(patience);
      fresh.stop();
      connection?.abort();
    };
  }, [client]);
}
