import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { watchLive } from "#/shared/client.ts";
import type { LiveEvent } from "#/shared/contract.ts";

import { api, orpc } from "./api.ts";
import { changePost, markDeleted } from "./cache.ts";
import { refreshMe } from "./me.ts";
import { scheduledQuery } from "./queries.ts";

/** A tab in the background lets go of its connection after this long. */
const PATIENCE_MS = 60_000;
/** However much goes out at once, we ask for new posts this often at most. */
const FRESH_MS = 4_000;

const NEW_PAGE_MS = 5_000;

/** Runs at once, then at most every so often, and always once more after the last call. */
function throttle(run: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let again = false;
  const rest = () => {
    timer = undefined;
    if (!again) return;
    again = false;
    start();
  };
  function start() {
    if (timer) again = true;
    else {
      run();
      timer = setTimeout(rest, ms);
    }
  }
  return { start, stop: () => clearTimeout(timer) };
}

/** Lists the reader may be in the middle of are never fetched again. They ask for new posts instead. */
function catchUp(client: QueryClient) {
  const isFeed = orpc.feeds.list.key()[0].join();
  void client.invalidateQueries({
    predicate: ({ queryKey: [path] }) => Array.isArray(path) && path.join() !== isFeed,
  });
}

function takeIn(client: QueryClient, event: LiveEvent, askFresh: () => void) {
  const { kind, id } = event;
  switch (kind) {
    case "resync":
      catchUp(client);
      break;
    case "published":
      askFresh();
      break;
    case "deleted":
      if (id) markDeleted(client, id);
      break;
    case "counts":
      if (id)
        changePost(client, id, (post) => ({
          ...post,
          counts: { ...post.counts, ...event.counts },
        }));
      break;
    case "reply":
      void client.invalidateQueries({
        queryKey: orpc.posts.replies.key({ input: { id: event.parentId } }),
      });
      break;
    case "inbox":
      void refreshMe(client);
      void client.invalidateQueries({ queryKey: orpc.notifications.list.key() });
      break;
    case "scheduled":
      void refreshMe(client);
      void client.invalidateQueries({ queryKey: scheduledQuery.queryKey });
      break;
  }
}

/** Keeps everything on the page current. Mount once, for someone who is signed in. */
export function useLiveUpdates() {
  const client = useQueryClient();
  useEffect(() => {
    const fresh = throttle(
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
          // The page was written a moment ago, so its first connection has nothing to catch up on.
          if (event.kind === "resync" && performance.now() < NEW_PAGE_MS) return;
          takeIn(client, event, fresh.start);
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

    if (!document.hidden) connect();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(patience);
      fresh.stop();
      connection?.abort();
    };
  }, [client]);
}
