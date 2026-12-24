import { QueryClient } from "@tanstack/react-query";
import { expect, test } from "vite-plus/test";

import type { FeedRow } from "#/shared/contract.ts";

import { person, plainPost, post, row } from "../../test/posts.ts";
import { changePost, closeRows, markDeleted, markRepostDeleted, reopenRows } from "./cache.ts";

const feed = (...rows: FeedRow[]) => ({ pages: [{ rows, next: null }], pageParams: [undefined] });
const rowsOf = (client: QueryClient) =>
  client.getQueryData<ReturnType<typeof feed>>(["feed"])!.pages[0]!.rows;

test("a post changes in every place it is cached, and only there", () => {
  const client = new QueryClient();
  const other = row(post("other"));
  client.setQueryData(
    ["feed"],
    feed(row(post("one")), other, row(post("quoting", { quote: plainPost("one") }))),
  );
  client.setQueryData(["page"], { post: post("one"), above: [] }, { updatedAt: 1000 });

  changePost(client, "one", (cached) => ({
    ...cached,
    counts: { ...cached.counts, likes: 5 },
  }));

  expect(rowsOf(client)).toMatchObject([
    { post: { counts: { likes: 5 } } },
    { post: { counts: { likes: 4 } } },
    { post: { counts: { likes: 4 }, quote: { counts: { likes: 5 } } } },
  ]);
  expect(client.getQueryData(["page"])).toMatchObject({ post: { counts: { likes: 5 } } });
  // Rows that stayed the same must not be drawn again.
  expect(rowsOf(client)[1]).toBe(other);
  // A change is not a fetch: what was old still is.
  expect(client.getQueryState(["page"])?.dataUpdatedAt).toBe(1000);
});

test("a deleted post leaves a note where it was, and its reposts just go", () => {
  const client = new QueryClient();
  client.setQueryData(
    ["feed"],
    feed(
      row(post("one")),
      row(post("one"), { key: "again", repostedBy: person("bo") }),
      row(post("quoting", { quote: plainPost("one") })),
    ),
  );
  client.setQueryData(["page"], { post: post("one"), above: [] });

  markDeleted(client, "one");

  expect(rowsOf(client)).toMatchObject([
    { kind: "deleted", key: "one", author: { handle: "ada" }, what: "post", wasLive: true },
    { kind: "closed", key: "again" },
    { kind: "post", post: { quote: { gone: "deleted" } } },
  ]);
  expect(client.getQueryData(["page"])).toEqual({
    post: { id: "one", gone: "deleted" },
    above: [],
  });
});

test("taking back your repost leaves a note on the day it was due", () => {
  const client = new QueryClient();
  const mine = {
    ...post("one").mine,
    repost: { id: "again", dueAt: "2026-12-24T12:00:00.000Z", live: true },
  };
  const shown = post("one", { mine });
  client.setQueryData(
    ["feed"],
    feed(
      row(shown),
      row(shown, { key: "mine", repostedBy: person("me") }),
      row(shown, { key: "theirs", repostedBy: person("bo") }),
    ),
  );

  markRepostDeleted(client, "one", person("me").id);

  expect(rowsOf(client)).toMatchObject([
    { kind: "post" },
    { kind: "deleted", key: "mine", what: "repost", dueAt: "2026-12-24T12:00:00.000Z" },
    { kind: "post" },
  ]);
});

test("rows that closed can be opened again", () => {
  const client = new QueryClient();
  const theirs = row(post("one", { author: person("bo") }));
  const [isTheirs, before] = [
    ({ post: shown }: typeof theirs) => shown.author.handle === "bo",
    feed(theirs, row(post("two"))),
  ];
  client.setQueryData(["feed"], before);
  closeRows(client, isTheirs, ["feed"]);
  expect(rowsOf(client).map(({ kind }) => kind)).toEqual(["closed", "post"]);
  reopenRows(client, isTheirs);
  expect(rowsOf(client)).toEqual(before.pages[0]!.rows);
});
