// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";

import type { FeedRow, LiveEvent } from "#/shared/contract.ts";

import { person, post, row } from "../../test/posts.ts";
import { useLiveUpdates } from "./live.ts";

/** What the server is about to say. */
const events = vi.hoisted((): LiveEvent[] => []);
vi.mock("./api.ts", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const { createApi } = await import("#/shared/client.ts");
  async function* live() {
    yield* events.splice(0);
    await new Promise(() => {});
  }
  return {
    api: { live },
    orpc: createTanstackQueryUtils(createApi({ origin: "http://localhost" })),
  };
});
afterEach(cleanup);

const dueAt = "2026-12-24T12:00:00.000Z";
const mine = { ...post("one").mine, repost: { id: "again", dueAt, live: false } };

/** What an open feed holds after the server said something. */
async function after(rows: FeedRow[], event: LiveEvent) {
  const client = new QueryClient();
  client.setQueryData(["feed"], rows);
  events.push(event);
  const Page = () => {
    useLiveUpdates();
    return null;
  };
  render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  );
  await vi.waitFor(() => expect(client.getQueryData(["feed"])).not.toBe(rows));
  return client.getQueryData(["feed"]);
}

test("a repost that someone takes back becomes a note, and the post stays", async () => {
  const theirs = row(post("one"), { key: "theirs", repostedBy: person("bo") });
  const event = { id: "other", authorId: person("bo").id, repostOf: "one", dueAt };
  expect(await after([theirs, row(post("one"))], { kind: "deleted", ...event })).toMatchObject([
    { kind: "deleted", key: "theirs", author: { handle: "bo" }, what: "repost", dueAt },
    { kind: "post", key: "one" },
  ]);
});

test("a page that is back online connects again at once", async () => {
  await after([row(post("one"))], { kind: "deleted", id: "one" });
  // Only a new connection takes this.
  events.push({ kind: "resync" });
  dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(events).toEqual([]));
});

test("your own repost is live once it went out", async () => {
  const event = { id: "again", authorId: "me", repostOf: "one" };
  expect(await after([row(post("one", { mine }))], { kind: "published", ...event })).toMatchObject([
    { post: { mine: { repost: { id: "again", live: true } } } },
  ]);
});
