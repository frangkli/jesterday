import { ORPCError } from "@orpc/server";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

import { startBus } from "#/server/bus.ts";
import { closeStreams } from "#/server/live.ts";
import { storage } from "#/server/media/storage.ts";
import type { LiveEvent } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { allRoutes } from "./routes.ts";
import { createWorld, inDays, type World } from "./world.ts";

// Nobody but its author may learn that a waiting post exists, from anything the API says. A new
// route fails here until it is added to `reads` or `writes`.

// No test here goes to the internet. The page only answers ann, so whoever sees what it says has it
// from her.
const PAGE = "https://quokka.org/page";
const internet = vi.hoisted(() => ({ isUp: false }));
vi.mock("#/server/media/page.ts", () => ({
  readPage: (address: string) =>
    internet.isUp
      ? { url: new URL(address), title: "Quokka news", description: "Some words", image: null }
      : null,
}));
async function previewAsAnn(url = PAGE) {
  internet.isUp = true;
  const card = await world.as(ann).media.link({ url });
  internet.isUp = false;
  expect(card).toMatchObject({ title: "Quokka news" });
}

const SECRET = /quokka/i;
/** These ask a thousand questions. */
const SLOW = { timeout: 60_000 };
const parts = (photo: string) => [
  { text: "A quokka hums, @may #QuokkaDay", media: [{ id: photo, alt: "A quokka on a rock" }] },
  { text: "Which quokka?", poll: { options: ["Quokka one", "Quokka two"], minutes: 60 } },
  { text: `More at ${PAGE}` },
];

let world: World;
let ann: string;
let bob: string;
let eve: string;
let may: string;
let original: string;
let second: string;
let list: string;
const planted = {
  post: newId(),
  quote: newId(),
  repost: newId(),
  deletedPost: newId(),
  deletedRepost: newId(),
};
let photos: { id: string; key: string }[];
let stopBus: () => Promise<void>;
let watching: { name: string; heard: LiveEvent[] }[];

beforeAll(async () => {
  world = await createWorld();
  [ann, bob, eve, may] = [
    await world.person("ann"),
    await world.person("bob"),
    await world.person("eve"),
    await world.person("may"),
  ];
  for (const id of [eve, bob, may]) await world.as(id).people.follow({ id: ann, on: true });
  await world.as(ann).people.follow({ id: eve, on: true });
  original = await world.post(bob, { text: "Out already" });
  second = await world.post(bob, { text: "Out as well" });
  list = newId();
  const fields = { id: list, name: "Friends", description: "", private: false };
  await world.as(eve).lists.create(fields);
  for (const personId of [ann, bob])
    await world.as(eve).lists.setMember({ id: list, personId, on: true });
  photos = [await world.upload(ann), await world.upload(ann)];
});
afterAll(async () => {
  closeStreams();
  await stopBus();
  await world.end();
});

type Api = ReturnType<World["as"]>;
/** Someone who follows ann, someone her posts name, someone whose posts she repeats, and a visitor. */
const viewers = () => ({ eve: eve, may: may, bob: bob, visitor: null });

/** Every GET route with everything worth asking it. `ids` are what a snoop could have guessed. */
const reads = (api: Api, ids: string[]): Record<string, (() => Promise<unknown>)[]> => {
  const feeds = ["for-you", "following", `list:${list}`];
  const about = [...ids, original, second];
  return {
    "me.get": [() => api.me.get()],
    "me.handle": [() => api.me.handle({ handle: "quokka" })],
    "me.muted": [() => api.me.muted({})],
    "me.blocked": [() => api.me.blocked({})],
    "me.words": [() => api.me.words()],
    "feeds.list": feeds.map((name) => () => api.feeds.list({ name })),
    "feeds.fresh": feeds.map((name) => () => api.feeds.fresh({ name, since: inDays(-90) })),
    "posts.get": about.map((id) => () => api.posts.get({ id })),
    "posts.replies": about.flatMap((id) => [
      ...(["relevant", "recent", "likes"] as const).map(
        (sort) => () => api.posts.replies({ id, sort }),
      ),
      () => api.posts.replies({ id, only: "hidden" }),
    ]),
    "posts.people": about.flatMap((id) =>
      (["likes", "reposts"] as const).map((what) => () => api.posts.people({ id, what })),
    ),
    "posts.quotes": about.map((id) => () => api.posts.quotes({ id })),
    "posts.saved": [() => api.posts.saved({})],
    "scheduled.list": [() => api.scheduled.list()],
    "drafts.list": [() => api.drafts.list()],
    "people.get": ["ann", "bob"].map((handle) => () => api.people.get({ handle })),
    "people.feed": (["posts", "replies", "reposts", "media", "likes"] as const).map(
      (tab) => () => api.people.feed({ handle: "ann", tab }),
    ),
    "people.connections": (["followers", "following", "known"] as const).map(
      (what) => () => api.people.connections({ handle: "ann", what }),
    ),
    "people.suggested": [() => api.people.suggested()],
    "people.find": ["", "ann", "quokka"].map((q) => () => api.people.find({ q })),
    "search.posts": ["quokka", '"quokka hums"', "#QuokkaDay", "from:ann", "-nothing"].flatMap((q) =>
      (["top", "latest", "media"] as const).map((sort) => () => api.search.posts({ q, sort })),
    ),
    "search.people": ["ann", "quokka"].map((q) => () => api.search.people({ q })),
    "search.trends": [() => api.search.trends()],
    "search.tags": ["qu", "quokkaday"].map((q) => () => api.search.tags({ q })),
    "notifications.list": (["all", "mentions"] as const).map(
      (tab) => () => api.notifications.list({ tab }),
    ),
    "notifications.fresh": (["all", "mentions"] as const).map(
      (tab) => () => api.notifications.fresh({ tab, since: inDays(-90) }),
    ),
    "lists.all": [() => api.lists.all({}), () => api.lists.all({ personId: ann })],
    "lists.joined": [() => api.lists.joined()],
    "lists.get": [list, ...ids].map((id) => () => api.lists.get({ id })),
    "lists.people": (["members", "followers"] as const).map(
      (what) => () => api.lists.people({ id: list, what }),
    ),
    "media.link": [() => api.media.link({ url: PAGE })],
  };
};

/** Everything that can be done to a post. */
const writes = (api: Api, id: string): Record<string, (() => Promise<unknown>)[]> => {
  const [on, off] = [
    { id, on: true },
    { id, on: false },
  ];
  const text = "Look";
  return {
    "posts.schedule": [
      () =>
        api.posts.schedule({
          id: newId(),
          parts: [{ text }],
          dueAt: inDays(30),
          quoteId: id,
        }),
    ],
    "posts.reply": [() => api.posts.reply({ postId: id, id: newId(), text })],
    "posts.remove": [() => api.posts.remove({ id })],
    "posts.like": [() => api.posts.like(on), () => api.posts.like(off)],
    "posts.save": [() => api.posts.save(on), () => api.posts.save(off)],
    "posts.vote": [() => api.posts.vote({ id, choice: 0 })],
    "posts.repost": [() => api.posts.repost({ postId: id, id: newId(), dueAt: inDays(30) })],
    "posts.unrepost": [() => api.posts.unrepost({ postId: id })],
    "posts.pin": [() => api.posts.pin(on), () => api.posts.pin(off)],
    "posts.policy": [() => api.posts.policy({ id, replyPolicy: "everyone" })],
    "posts.hide": [() => api.posts.hide(on), () => api.posts.hide(off)],
    "posts.hideReply": [() => api.posts.hideReply(on), () => api.posts.hideReply(off)],
    "posts.mute": [() => api.posts.mute(on), () => api.posts.mute(off)],
    "posts.seen": [() => api.posts.seen({ ids: [id] })],
    "posts.untag": [() => api.posts.untag({ id })],
    "posts.report": [() => api.posts.report({ id, reason: "spam" })],
  };
};

/** What an answer or an error says. Any other error is a bug, not an answer. */
const said = (call: Promise<unknown>) =>
  call.catch((error: unknown) => {
    if (error instanceof ORPCError) return { error: error.toJSON() };
    throw error;
  });

/** What each route says. Only the moment of asking is left out, as it always differs. */
async function answers(calls: Record<string, (() => Promise<unknown>)[]>) {
  const all: Record<string, string> = {};
  for (const [route, asks] of Object.entries(calls)) {
    const text = JSON.stringify(await Promise.all(asks.map((ask) => said(ask()))));
    all[route] = text.replaceAll(/"asOf":"[^"]*"/g, "");
  }
  return all;
}

async function everyoneReads() {
  const all: Record<string, Record<string, string>> = {};
  for (const [name, id] of Object.entries(viewers()))
    all[name] = await answers(reads(world.as(id), Object.values(planted)));
  return all;
}

/** The routes whose answer has a trace of what ann wrote, for each viewer. */
const traces = (all: Record<string, Record<string, string>>) =>
  Object.fromEntries(
    Object.entries(all).map(([viewer, routes]) => [
      viewer,
      Object.keys(routes).filter((route) => {
        const files = photos.flatMap(({ id, key }) => [id, key]);
        return SECRET.test(routes[route]!) || files.some((file) => routes[route]!.includes(file));
      }),
    ]),
  );

test("this file knows every route", () => {
  const api = world.as(null);
  const known = [...Object.keys(reads(api, [])), ...Object.keys(writes(api, original))];
  const wanted = [...allRoutes()].flatMap(([route, method]) =>
    method === "GET" || route.startsWith("posts.") ? route : [],
  );
  // `live` is listened to all the time instead.
  expect([...known, "live"].toSorted()).toEqual(wanted.toSorted());
});

test(
  "until its day nothing tells of a post, and nothing tells it from one that never existed",
  SLOW,
  async () => {
    watching = Object.entries(viewers()).map(([name]) => ({ name, heard: [] }));
    await Promise.all(
      Object.values(viewers()).map(async (id, index) => {
        const stream = await world.as(id).live();
        void (async () => {
          for await (const event of stream) watching[index]!.heard.push(event);
        })();
      }),
    );
    // Each page says it once when it opens, and again when the bus connects.
    const resyncs = () => watching.map(({ heard }) => heard.length);
    await expect.poll(resyncs).toEqual([1, 1, 1, 1]);
    stopBus = startBus();
    await expect.poll(resyncs).toEqual([2, 2, 2, 2]);

    const before = await everyoneReads();
    const { posts, drafts } = world.as(ann);
    const dueAt = inDays(30);
    await drafts.save({
      id: newId(),
      body: {
        parts: [{ text: "Another quokka", media: [], poll: null }],
        dueAt,
        quoteId: original,
        replyPolicy: "everyone",
        sensitive: false,
        tagged: [],
      },
    });
    await previewAsAnn();
    const tagged = [may];
    await posts.schedule({ id: planted.post, parts: parts(photos[0]!.id), dueAt, tagged });
    await posts.schedule({
      id: planted.quote,
      // The second with this tag, which makes it popular on its day.
      parts: [{ text: "This quokka agrees, @may #QuokkaDay" }],
      dueAt,
      quoteId: original,
    });
    await posts.repost({ postId: original, id: planted.repost, dueAt });
    await posts.schedule({ id: planted.deletedPost, parts: parts(photos[1]!.id), dueAt, tagged });
    await posts.remove({ id: planted.deletedPost });
    await posts.repost({ postId: second, id: planted.deletedRepost, dueAt });
    await posts.unrepost({ postId: second });

    // The same questions about the same ids, which did not exist the first time.
    const after = await everyoneReads();
    expect(after).toEqual(before);
    expect(traces(after)).toEqual({ eve: [], may: [], bob: [], visitor: [] });
    for (const id of Object.values(viewers())) {
      const tried = async (post: string) =>
        JSON.stringify(await answers(writes(world.as(id), post)), null, 1).replaceAll(post, "ID");
      const expected = await tried(newId());
      for (const post of Object.values(planted)) expect(await tried(post)).toBe(expected);
    }
    for (const table of ["notifications", "hiddenPosts", "reports", "hashtags"] as const) {
      const rows = await world.db
        .selectFrom(table)
        .selectAll()
        .where("postId", "in", Object.values(planted))
        .execute();
      expect(rows).toEqual([]);
    }

    // Nothing that ann does to it herself is said aloud either. The next test needs it to stay.
    const { "posts.remove": _, ...others } = writes(world.as(ann), planted.post);
    await answers(others);

    // A like comes last, so once it arrives everything before it would have.
    await world.as(ann).posts.like({ id: second, on: true });
    const last = { kind: "counts", posts: [{ id: second, counts: expect.anything() }] };
    for (const { name, heard } of watching) {
      await expect.poll(() => heard.at(-1), { timeout: 5_000 }).toEqual(last);
      expect(heard.slice(2)).toEqual(name === "bob" ? [{ kind: "inbox" }, last] : [last]);
    }

    for (const { heard } of watching) heard.length = 0;
  },
);

test(
  "on its day the same questions find it, and once deleted nothing repeats a word of it",
  SLOW,
  async () => {
    await world.publish();
    const out = traces(await everyoneReads());
    const everywhere = [
      "feeds.list",
      "posts.get",
      "posts.quotes",
      "people.feed",
      "search.posts",
      "search.trends",
      "search.tags",
    ];
    expect(out).toEqual({
      eve: everywhere,
      may: [...everywhere, "notifications.list"],
      bob: [...everywhere, "notifications.list"],
      visitor: everywhere,
    });
    // People do all they can to it, so that a trace could be left anywhere.
    const mine = newId();
    for (const id of [eve, may]) {
      const { posts } = world.as(id);
      await posts.like({ id: planted.post, on: true });
      await posts.save({ id: planted.post, on: true });
      await posts.vote({ id: planted.post, choice: 0 });
      await posts.reply({ postId: planted.post, id: newId(), text: "Nice" });
    }
    await world.as(eve).posts.schedule({
      id: mine,
      parts: [{ text: "Look at this" }],
      dueAt: inDays(30),
      quoteId: planted.post,
    });
    await world.publish();
    expect(traces(await everyoneReads()).may).toContain("posts.saved");

    for (const id of [planted.post, planted.quote]) await world.as(ann).posts.remove({ id });
    expect(traces(await everyoneReads())).toEqual({ eve: [], may: [], bob: [], visitor: [] });
    const { post } = await world.as(may).posts.get({ id: mine });
    expect(post.quote).toEqual({ id: planted.post, gone: "deleted" });
    for (const { key } of photos) expect(await storage().has(key)).toBe(false);
    // Its own row keeps nothing either.
    const rows = await world.db
      .selectFrom("posts")
      .selectAll()
      .where("id", "in", [planted.post, planted.quote, planted.deletedPost])
      .execute();
    expect(JSON.stringify(rows)).not.toMatch(SECRET);

    const deleted = (heard: LiveEvent[]) => heard.filter(({ kind }) => kind === "deleted");
    for (const { heard } of watching) {
      await expect.poll(() => deleted(heard).length).toBe(2);
      expect(JSON.stringify(heard)).not.toMatch(SECRET);
    }
  },
);

// That an id is taken can't be hidden, because the browser makes them up. SECURITY.md says so too. But
// not by whom or for what.
test("using its id for something else says the same as for any other taken id", async () => {
  const { id: waiting } = await world
    .as(ann)
    .posts.schedule({ id: newId(), parts: [{ text: "Not yet" }], dueAt: inDays(30) });
  const { posts } = world.as(eve);
  const tries = [
    (id: string) => posts.schedule({ id, parts: [{ text: "Mine" }], dueAt: inDays(30) }),
    (id: string) => posts.reply({ id, postId: original, text: "Mine" }),
    (id: string) => posts.repost({ id, postId: original, dueAt: inDays(30) }),
  ];
  for (const attempt of tries)
    expect(await said(attempt(waiting))).toEqual(await said(attempt(second)));
});

test("whoever writes the same link sees what the page says to them, and nothing of ann's card", async () => {
  // Nobody asked for this one before.
  const url = "https://quokka.org/other";
  const text = `Look at ${url}`;
  await previewAsAnn(url);
  const { post } = await world
    .as(ann)
    .posts.schedule({ id: newId(), parts: [{ text }], dueAt: inDays(30) });
  expect(post).toMatchObject({ parts: [{ link: { title: "Quokka news" } }] });
  const reply = await world.as(eve).posts.reply({ id: newId(), postId: original, text });
  expect(reply.parts[0]!.link).toBeNull();
  expect(await world.as(eve).media.link({ url })).toBeNull();
});
