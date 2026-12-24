import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

import { createWorld, type World } from "../../test/world.ts";
import { type Notice, notify } from "./notify.ts";

let world: World;
let listener: pg.Client;
let ann: string;
let bob: string;
const heard: string[] = [];

beforeAll(async () => {
  world = await createWorld();
  listener = new pg.Client({ connectionString: world.url });
  listener.on("notification", ({ payload }) => heard.push(payload!));
  await listener.connect();
  await listener.query("LISTEN events");
});
afterAll(async () => {
  await listener.end();
  await world.end();
});

beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob] = [await world.person("ann"), await world.person("bob")];
  // Postgres delivers what is pending before it answers the next query.
  await listener.query("SELECT 1");
  heard.length = 0;
});

async function send(...notices: Notice[]) {
  await world.db.transaction().execute((tx) => notify(tx, notices));
  const { rows } = await listener.query<{ user_id: string; kind: string }>(
    "SELECT user_id, kind FROM notifications ORDER BY created_at, id",
  );
  return rows.map((row) => `${row.user_id === ann ? "ann" : "bob"}: ${row.kind}`);
}

test("writes it and tells that person's pages, once", async () => {
  const post = await world.post(ann);
  const like: Notice = { to: ann, kind: "like", actorId: bob, postId: post };
  expect(await send(like)).toEqual(["ann: like"]);
  expect(await send(like)).toEqual(["ann: like"]);
  expect(heard).toEqual([JSON.stringify({ kind: "inbox", to: ann })]);
});

test("one post tells one person once, for the strongest reason", async () => {
  const post = await world.post(bob);
  const about = { to: ann, actorId: bob, postId: post };
  expect(
    await send(
      { ...about, kind: "quote" },
      { ...about, kind: "mention" },
      { ...about, kind: "tag" },
    ),
  ).toEqual(["ann: quote"]);
});

test("several people may do the same thing at once", async () => {
  const cat = await world.person("cat");
  const post = await world.post(ann);
  expect(
    await send(
      { to: ann, kind: "repost", actorId: bob, postId: post },
      { to: ann, kind: "repost", actorId: cat, postId: post },
      { to: ann, kind: "published", actorId: null, postId: post },
    ),
  ).toHaveLength(3);
  expect(heard).toHaveLength(1);
});

describe("stays quiet", () => {
  test("about yourself", async () => {
    expect(
      await send({ to: ann, kind: "like", actorId: ann, postId: await world.post(ann) }),
    ).toEqual([]);
    expect(heard).toEqual([]);
  });

  test("when either has blocked the other, or the actor is muted", async () => {
    const follow: Notice = { to: ann, kind: "follow", actorId: bob, postId: null };
    const block = (blockerId: string, blockedId: string) =>
      world.db.insertInto("blocks").values({ blockerId, blockedId }).execute();
    await block(ann, bob);
    expect(await send(follow)).toEqual([]);
    await world.db.deleteFrom("blocks").execute();
    await block(bob, ann);
    expect(await send(follow)).toEqual([]);
    await world.db.deleteFrom("blocks").execute();
    await world.db.insertInto("mutes").values({ muterId: ann, mutedId: bob }).execute();
    expect(await send(follow)).toEqual([]);
    await world.db.deleteFrom("mutes").execute();
    expect(await send(follow)).toEqual(["ann: follow"]);
  });

  test("in a conversation they muted, however deep", async () => {
    const root = await world.post(ann);
    const reply = await world.post(bob, { parentId: root, rootId: root });
    await world.db.insertInto("mutedConversations").values({ userId: ann, rootId: root }).execute();
    expect(
      await send(
        { to: ann, kind: "reply", actorId: bob, postId: reply },
        { to: ann, kind: "like", actorId: bob, postId: root },
      ),
    ).toEqual([]);
  });
});
