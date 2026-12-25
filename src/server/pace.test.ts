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

  for (let count = 1; count < 30; count++) await reply(bob);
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
