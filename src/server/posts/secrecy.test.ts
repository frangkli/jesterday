import type { ORPCError } from "@orpc/server";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import type { LiveEvent } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";
import { startBus } from "../bus.ts";
import { closeStreams } from "../live.ts";

let world: World;
let ann: string;
let eve: string;
let live: string;

beforeAll(async () => {
  world = await createWorld();
  [ann, eve] = [await world.person("ann"), await world.person("eve")];
  live = await world.post(ann);
});
afterAll(() => world.end());

const schedule = (more: object = {}) =>
  world.as(ann).posts.schedule({
    id: newId(),
    parts: [{ text: "Not yet, @eve #secret" }],
    dueAt: inDays(30),
    ...more,
  });

/** Everything an answer says, without the id that was asked about. */
async function answer(call: () => Promise<unknown>, id: string) {
  const said = await call().then(
    (value) => ({ value }),
    (error: ORPCError<string, unknown>) => ({ error: error.toJSON() }),
  );
  return JSON.stringify(said).replaceAll(id, "ID");
}

/** Every route about posts that takes an id. A new one belongs here. */
const routes = (
  api: ReturnType<World["as"]>,
  id: string,
): Record<string, () => Promise<unknown>> => ({
  get: () => api.posts.get({ id }),
  replies: () => api.posts.replies({ id }),
  remove: () => api.posts.remove({ id }),
  like: () => api.posts.like({ id, on: true }),
  unlike: () => api.posts.like({ id, on: false }),
  save: () => api.posts.save({ id, on: true }),
  vote: () => api.posts.vote({ id, choice: 0 }),
  repost: () => api.posts.repost({ postId: id, id: newId(), dueAt: inDays(30) }),
  unrepost: () => api.posts.unrepost({ postId: id }),
  reply: () => api.posts.reply({ postId: id, id: newId(), text: "Hi" }),
  pin: () => api.posts.pin({ id, on: true }),
  unpin: () => api.posts.pin({ id, on: false }),
  policy: () => api.posts.policy({ id, replyPolicy: "everyone" }),
  hide: () => api.posts.hide({ id, on: true }),
  unhide: () => api.posts.hide({ id, on: false }),
  mute: () => api.posts.mute({ id, on: true }),
  unmute: () => api.posts.mute({ id, on: false }),
  seen: () => api.posts.seen({ ids: [id] }),
  likes: () => api.posts.people({ id, what: "likes" }),
  reposts: () => api.posts.people({ id, what: "reposts" }),
  quotes: () => api.posts.quotes({ id }),
  report: () => api.posts.report({ id, reason: "spam" }),
  quote: () =>
    api.posts.schedule({ id: newId(), parts: [{ text: "Look" }], dueAt: inDays(30), quoteId: id }),
});

test("a waiting post answers a stranger exactly like one that never existed", async () => {
  const [waiting, thrownAway, never] = [await schedule(), await schedule(), newId()];
  await world.as(ann).posts.remove({ id: thrownAway.id });
  const repost = await world.as(ann).posts.repost({ postId: live, id: newId(), dueAt: inDays(30) });
  const poll = await schedule({
    parts: [{ text: "Which?", poll: { options: ["Yes", "No"], minutes: 60 } }],
  });

  for (const viewer of [eve, null])
    for (const name of Object.keys(routes(world.as(viewer), never))) {
      const said = (id: string) => answer(routes(world.as(viewer), id)[name]!, id);
      const expected = await said(never);
      for (const { id } of [waiting, thrownAway, repost, poll])
        expect(`${name}: ${await said(id)}`).toBe(`${name}: ${expected}`);
    }
  // And nothing was written along the way.
  expect(await world.db.selectFrom("notifications").select("id").execute()).toEqual([]);
  expect(await world.db.selectFrom("hiddenPosts").select("postId").execute()).toEqual([]);
  expect(await world.db.selectFrom("reports").select("id").execute()).toEqual([]);
});

test("using its id for something else says the same as for any other taken id", async () => {
  const { id: waiting } = await schedule();
  const api = world.as(eve).posts;
  const tries = [
    (id: string) => api.schedule({ id, parts: [{ text: "Mine" }], dueAt: inDays(30) }),
    (id: string) => api.reply({ id, postId: live, text: "Mine" }),
    (id: string) => api.repost({ id, postId: live, dueAt: inDays(30) }),
  ];
  for (const attempt of tries)
    expect(await answer(() => attempt(waiting), waiting)).toBe(
      await answer(() => attempt(live), live),
    );
});

test("nothing around it moves, and no open page hears of it", async () => {
  const quoted = await world.post(eve);
  const stopBus = startBus();
  const pages = await Promise.all(
    [eve, null, ann].map(async (viewer) => {
      const events: LiveEvent[] = [];
      const stream = await world.as(viewer).live();
      void (async () => {
        for await (const event of stream) events.push(event);
      })();
      return events;
    }),
  );
  await expect.poll(() => pages.map((events) => events.length)).toEqual([2, 2, 2]);

  const before = await world.as(eve).posts.get({ id: quoted });
  const { id } = await schedule({ quoteId: quoted });
  await world.as(ann).posts.repost({ postId: quoted, id: newId(), dueAt: inDays(30) });
  await world.as(ann).posts.remove({ id });
  await world.as(ann).posts.unrepost({ postId: quoted });
  expect(await world.as(eve).posts.get({ id: quoted })).toEqual(before);
  expect((await world.as(eve).posts.quotes({ id: quoted })).rows).toEqual([]);
  expect((await world.as(eve).posts.people({ id: quoted, what: "reposts" })).items).toEqual([]);

  // A like comes last, so once it arrives everything before it would have.
  await world.as(ann).posts.like({ id: quoted, on: true });
  const last = { kind: "counts", id: quoted, counts: expect.anything() };
  await expect.poll(() => pages[1]!.at(-1)).toEqual(last);
  expect(pages[1]!.slice(2)).toEqual([last]);
  expect(pages[0]!.slice(2)).toEqual([last, { kind: "inbox" }]);
  expect(pages[2]!.slice(2)).toEqual([
    ...Array.from({ length: 4 }, () => ({ kind: "scheduled" })),
    last,
  ]);
  closeStreams();
  await stopBus();
});
