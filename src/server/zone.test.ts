import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { addPosts, follow } from "../../test/scene.ts";
import { createWorld, type World } from "../../test/world.ts";
import { timeZoneOf } from "./zone.ts";

let world: World;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());

const LA = "America/Los_Angeles";
const zone = (headers: Record<string, string>) => timeZoneOf(world.db, new Headers(headers));

test("comes from a header or the website’s cookie, and is UTC when it makes no sense", async () => {
  expect(await zone({})).toBe("UTC");
  expect(await zone({ "x-time-zone": LA })).toBe(LA);
  expect(await zone({ cookie: "theme=dark; time-zone=America%2FLos_Angeles" })).toBe(LA);
  expect(await zone({ cookie: "time-zone=Etc%2FGMT%2B8; sample=a" })).toBe("Etc/GMT+8");
  expect(await zone({ "x-time-zone": "Asia/Tokyo", cookie: `time-zone=${LA}` })).toBe("Asia/Tokyo");
  // Postgres reads an offset the other way round, and would fail on the rest.
  for (const name of ["+05:30", "Mars/Olympus", "", "%E0%A4%A", "'; DROP TABLE users; --"]) {
    expect(await zone({ "x-time-zone": name })).toBe("UTC");
    expect(await zone({ cookie: `time-zone=${name}` })).toBe("UTC");
  }
});

test("days begin where the reader is, also when the clocks change", async () => {
  const [me, ann] = [await world.person("me"), await world.person("ann")];
  await follow(world.db, me, ann);
  const at = (time: string) => (Date.now() - Date.parse(time)) / 3_600_000;
  // In Los Angeles this Sunday has 25 hours: it ends on Monday at 8:00 in UTC.
  await addPosts(
    world.db,
    { id: "early", by: ann, ago: at("2025-11-02T06:30Z"), deleted: "waiting" },
    { id: "sunday", by: ann, ago: at("2025-11-02T07:30Z"), deleted: "waiting" },
    { id: "midnight", by: ann, ago: at("2025-11-03T07:30Z"), deleted: "waiting" },
    { id: "monday", by: ann, ago: at("2025-11-03T08:30Z"), deleted: "waiting" },
  );
  const notes = async (headers: Record<string, string>) => {
    const { feeds, people } = world.as(me, headers);
    const pages = [
      await feeds.list({ name: "following" }),
      await feeds.list({ name: "for-you" }),
      await people.feed({ handle: "ann", tab: "posts" }),
    ];
    const [first, ...others] = pages.map(({ rows }) =>
      rows.map((row) => (row.kind === "deleted" ? [row.key.split(":").at(-1), row.count] : row)),
    );
    for (const other of others) expect(other).toEqual(first);
    return first;
  };
  expect(await notes({ "x-time-zone": LA })).toEqual([
    ["2025-11-03", 1],
    ["2025-11-02", 2],
    ["2025-11-01", 1],
  ]);
  expect(await notes({})).toEqual([
    ["2025-11-03", 2],
    ["2025-11-02", 2],
  ]);
});
