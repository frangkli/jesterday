import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, type World } from "../../test/world.ts";

let world: World;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());

test("nobody can flood others with replies", async () => {
  const people = await Promise.all(
    Array.from({ length: 12 }, (_, index) => world.person(`person${index}`)),
  );
  const [ann = "", bob = ""] = people;
  const postId = await world.post(ann);
  const reply = (id: string, text = "Hi") =>
    world.as(id).posts.reply({ id: newId(), postId, text });
  const everyone = people.map((_, index) => `@person${index}`).join(" ");
  await reply(bob, everyone);
  // Its author hears of the reply, and of the others ten hear that they are named.
  expect(await world.told()).toHaveLength(11);

  // Also not by sending them all at the same moment.
  const sent = await Promise.allSettled(Array.from({ length: 60 }, () => reply(bob)));
  expect(sent.filter(({ status }) => status === "fulfilled")).toHaveLength(29);
  await expect(reply(bob)).rejects.toMatchObject({
    status: 429,
    message: "That’s a lot of replies. Try again in a few minutes.",
  });
  await reply(ann);
  await world.db
    .updateTable("posts")
    .set({ publishedAt: new Date(Date.now() - 6 * 60_000) })
    .where("authorId", "=", bob)
    .execute();
  await reply(bob);
});

test("no limit gives way to many requests at the same moment", async () => {
  const carl = await world.person("carl");
  const api = world.as(carl);
  const people = await Promise.all(
    Array.from({ length: 60 }, (_, index) => world.person(`reported${index}`)),
  );
  const row = { ownerId: carl, kind: "image", type: "image/webp", bytes: 1, width: 1, height: 1 };
  await world.db
    .insertInto("media")
    .values(Array.from({ length: 995 }, () => Object.assign({ id: newId(), key: newId() }, row)))
    .execute();
  await world.db
    .insertInto("mutedWords")
    .values(Array.from({ length: 195 }, (_, index) => ({ userId: carl, word: `${index}` })))
    .execute();
  const upload = { kind: "image", type: "image/webp", bytes: 9, width: 9, height: 6 } as const;
  const allowed = async (attempts: Promise<unknown>[]) =>
    (await Promise.allSettled(attempts)).filter(({ status }) => status === "fulfilled").length;
  expect(await allowed(people.map((id) => api.people.report({ id, reason: "spam" })))).toBe(50);
  expect(await allowed(people.slice(0, 20).map(() => api.media.start(upload)))).toBe(5);
  expect(
    await allowed(people.slice(0, 20).map((id) => api.me.setWord({ word: id, on: true }))),
  ).toBe(5);
});
