import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";

let world: World;
let ann: string;
let bob: string;
let list: string;

beforeAll(async () => {
  world = await createWorld();
  [ann, bob] = [await world.person("ann"), await world.person("bob")];
  await world.as(bob).people.follow({ id: ann, on: true });
  await world.as(ann).people.follow({ id: bob, on: true });
  list = newId();
  const fields = { id: list, name: "Friends", description: "", private: false };
  await world.as(bob).lists.create(fields);
  for (const personId of [ann, bob])
    await world.as(bob).lists.setMember({ id: list, personId, on: true });
});
afterAll(() => world.end());

const PAST = "2020-01-01T00:00:00Z";

/** Everything a page could learn without asking for one post. A new route belongs here. */
async function everything(viewer: string | null) {
  const api = world.as(viewer);
  const names = ["for-you", "following", `list:${list}`];
  const tabs = ["posts", "replies", "reposts", "media"] as const;
  const said = {
    feeds: await Promise.all(names.map((name) => api.feeds.list({ name }))),
    fresh: await Promise.all(names.map((name) => api.feeds.fresh({ name, since: PAST }))),
    tabs: await Promise.all(tabs.map((tab) => api.people.feed({ handle: "ann", tab }))),
    profile: await api.people.get({ handle: "ann" }),
    search: await Promise.all(
      ["walrus", "#walrus", "from:ann", "-nothing"].flatMap((q) =>
        (["top", "latest", "media"] as const).map((sort) => api.search.posts({ q, sort })),
      ),
    ),
    trends: await api.search.trends(),
    list: await api.lists.get({ id: list }),
    people: await api.search.people({ q: "ann" }),
    suggested: await api.people.suggested(),
    notifications: viewer && (await api.notifications.list({})),
  };
  // The moments of reading differ each time.
  return JSON.stringify(said).replaceAll(/"asOf":"[^"]*"/g, "");
}

test("nobody learns of what waits, or of what was taken back before its day", async () => {
  const live = await world.post(bob, { text: "Out already" });
  const before = { bob: await everything(bob), out: await everything(null) };
  const own = await everything(ann);

  const write = (more: object = {}) =>
    world.as(ann).posts.schedule({
      id: newId(),
      parts: [{ text: "A walrus sings, @bob #walrus" }],
      dueAt: inDays(30),
      ...more,
    });
  await write({ tagged: [bob] });
  await write({ quoteId: live });
  await world.as(ann).posts.remove({ id: (await write()).id });
  await world.as(ann).posts.repost({ postId: live, id: newId(), dueAt: inDays(30) });

  expect(await everything(bob)).toBe(before.bob);
  expect(await everything(null)).toBe(before.out);
  // Its author sees the number on their own profile and their repost on the post, nothing else here.
  const { waiting } = await world.as(ann).people.get({ handle: "ann" });
  expect(waiting).toMatchObject({ count: 3, nextAt: expect.any(String) });
  const marks = /"(waiting|repost)":(\{[^}]*\}|null)/g;
  expect((await everything(ann)).replaceAll(marks, "")).toBe(own.replaceAll(marks, ""));

  // The same questions find it on its day, so they were the right ones.
  await world.publish();
  const after = await everything(bob);
  expect(after.match(/A walrus sings/g)!.length).toBeGreaterThan(10);
  expect(after).toContain('"tag":"walrus","posts":2');
  const feed = await world.as(bob).feeds.list({ name: "following" });
  expect(feed.rows.map((row) => row.kind).toSorted()).toEqual(["deleted", "post", "post", "post"]);
  expect(feed.rows.find((row) => row.kind === "deleted")).toMatchObject({
    author: { handle: "ann" },
    what: "post",
    count: 1,
    wasLive: false,
  });
});
