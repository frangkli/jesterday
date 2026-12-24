import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import { expect, test, vi } from "vite-plus/test";

import type { FeedPage } from "#/shared/contract.ts";

import { post, row } from "../../test/posts.ts";
import { closeRows } from "./cache.ts";
import { feedQuery, startAgain } from "./queries.ts";

vi.mock("./api.ts", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const { createApi } = await import("#/shared/client.ts");
  const api = createApi({ origin: "http://localhost" });
  return { api, orpc: createTanstackQueryUtils(api) };
});

test("what is put away while the next page loads stays away", async () => {
  const client = new QueryClient();
  const query = feedQuery("following");
  const asOf = "2026-12-24T12:00:00.000Z";
  client.setQueryData(query.queryKey, {
    pages: [{ rows: [row(post("one")), row(post("two"))], next: "more", asOf }],
    pageParams: [undefined],
  });
  const page = Promise.withResolvers<FeedPage>();
  const feed = new InfiniteQueryObserver(client, { ...query, queryFn: () => page.promise });
  const stop = feed.subscribe(() => {});

  const fetching = feed.fetchNextPage();
  closeRows(client, ({ post: { id } }) => id === "one");
  page.resolve({ rows: [row(post("three"))], next: null, asOf });
  await fetching;

  const rows = client.getQueryData(query.queryKey)?.pages.flatMap((loaded) => loaded.rows);
  expect(rows?.map(({ kind }) => kind)).toEqual(["closed", "post", "post"]);
  stop();
});

test("an old page that arrives after the list started again doesn’t bring the old ones back", async () => {
  const client = new QueryClient();
  const query = feedQuery("following");
  const pageOf = (id: string, next: string | null) => ({
    rows: [row(post(id))],
    next,
    asOf: "2026-12-24T12:00:00.000Z",
  });
  client.setQueryData(query.queryKey, {
    pages: [pageOf("old", "more")],
    pageParams: [undefined],
  });
  const page = Promise.withResolvers<FeedPage>();
  const feed = new InfiniteQueryObserver(client, { ...query, queryFn: () => page.promise });
  const stop = feed.subscribe(() => {});

  const fetching = feed.fetchNextPage();
  await startAgain(client, query, pageOf("new", "other"));
  page.resolve(pageOf("older", null));
  await fetching;

  const ids = client
    .getQueryData(query.queryKey)
    ?.pages.flatMap(({ rows }) => rows.map((shown) => shown.kind === "post" && shown.post.id));
  expect(ids).toEqual(["new"]);
  expect(feed.getCurrentResult()).toMatchObject({ hasNextPage: true, isFetchingNextPage: false });
  stop();
});
