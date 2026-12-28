import { sql } from "kysely";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

import { createWorld, type World } from "../../../test/world.ts";
import { isPublishing, startPublisher } from "./publisher.ts";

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

  expect(await isPublishing()).toBe(false);
  stop = startPublisher();
  await expect.poll(isPublishing).toBe(true);
  // This process doesn't publish any more, for whatever reason.
  await stop();
  vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 121_000);
  expect(await isPublishing()).toBe(false);
  stop = startPublisher();

  await rename("left_to_tell", "broken");
  await expect.poll(complaint).toContain("left_to_tell");
  expect(await isPublishing()).toBe(true);
  await rename("broken", "left_to_tell");

  await rename("hashtags", "broken");
  const id = await world.post(await world.person("ann"), { waiting: true });
  await sql`UPDATE posts SET due_at = now() - interval '3 minutes'`.execute(world.db);
  await expect.poll(complaint).toMatch(new RegExp(`${id}.*hashtags`));
  expect(await isPublishing()).toBe(false);
  complaints.mockRestore();
});
