import { sql } from "kysely";
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from "vite-plus/test";

import { createWorld, type World } from "../../../test/world.ts";
import { howPublishingGoes, startPublisher } from "./publisher.ts";

let world: World;
let stop: () => Promise<void>;
beforeAll(async () => {
  process.env.PUBLISH_EVERY_MS = "20";
  world = await createWorld();
});
afterAll(async () => {
  await stop();
  await world.end();
});

test("only posts that don’t go out are bad for the health of the site", async () => {
  const complaints = vi.spyOn(console, "error").mockReturnValue();
  const complaint = () => String(complaints.mock.lastCall);
  const rename = (from: string, to: string) =>
    sql`ALTER TABLE ${sql.table(from)} RENAME TO ${sql.table(to)}`.execute(world.db);

  const isWell = async () => (await howPublishingGoes()).isWell;

  expect(await isWell()).toBe(false);
  stop = startPublisher();
  await expect.poll(isWell).toBe(true);
  // This process doesn't publish any more, for whatever reason.
  await stop();
  vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 121_000);
  expect(await isWell()).toBe(false);
  stop = startPublisher();

  await rename("left_to_tell", "broken");
  await expect.poll(complaint).toContain("left_to_tell");
  expect(await isWell()).toBe(true);
  await rename("broken", "left_to_tell");

  await rename("hashtags", "broken");
  const ann = await world.person("ann");
  const isLate = () =>
    sql`UPDATE posts SET due_at = now() - interval '3 minutes' WHERE published_at IS NULL`.execute(
      world.db,
    );
  const id = await world.post(ann, { waiting: true });
  await isLate();
  await expect.poll(complaint).toMatch(new RegExp(`${id}.*hashtags`));
  expect(await howPublishingGoes()).toEqual({ isWell: true, late: 1 });
  for (let more = 0; more < 20; more++) await world.post(ann, { waiting: true });
  await isLate();
  expect(await isWell()).toBe(false);
  await rename("broken", "hashtags");
  complaints.mockRestore();
});

test("posts go out while pages have taken every connection to the database", async () => {
  const id = await world.post(await world.person("bob"), { waiting: true });
  await stop();
  await sql`UPDATE posts SET due_at = now() WHERE id = ${id}`.execute(world.db);
  const { promise: isOver, resolve: letGo } = Promise.withResolvers<void>();
  onTestFinished(() => letGo());
  for (let taken = 0; taken < 10; taken++) void world.db.connection().execute(() => isOver);
  stop = startPublisher();
  await expect
    .poll(() => world.heard())
    .toContainEqual(expect.objectContaining({ kind: "published", id }));
});
