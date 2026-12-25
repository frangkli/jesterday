import { readdir } from "node:fs/promises";

import { ORPCError } from "@orpc/server";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { allRoutes, call, goodInputs } from "./routes.ts";
import { createWorld, inDays, type World } from "./world.ts";

// No test here goes to the internet.
vi.mock("#/server/media/page.ts", () => ({ readPage: () => null }));

let world: World;
let ann: string;
let bob: string;

beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob] = [await world.person("ann"), await world.person("bob")];
});

const manyLetters = Array.from({ length: 2000 }, (_, n) => String.fromCodePoint(0x4e00 + n * 7));
const [IN_A_MONTH, NEVER] = [inDays(30), "0000000000000000"];
const ODD_TEXTS = [
  "",
  " ",
  "\0",
  "a\0b",
  "\uD800",
  "\u202E\u200B\u3164",
  "'; DROP TABLE users; --",
  "<script>alert(1)</script>",
  "%_\\",
  "((((",
  "[a-",
  "👩‍👩‍👧‍👦".repeat(60),
  "e\u0301\u0302".repeat(90),
  "https://example.com/\0",
  `https://example.com/${manyLetters.join("")}`,
  "x".repeat(100_000),
  "infinity",
  "9".repeat(20),
  "z".repeat(16),
  "0000-01-01T00:00:00Z",
  "9999-12-31T23:59:59Z",
  IN_A_MONTH.replace("Z", "+23:59"),
  `9999-99-99T99:99:99.999999Z|${NEVER}`,
  `2026-02-30T00:00:00.000000Z|${NEVER}`,
  `0000-01-01T00:00:00.000000Z|${NEVER}`,
  `9999-12-31T23:59:59.999999Z|${NEVER}`,
  `2026-12-01T00:00:00.000000Z|${"9".repeat(40)}:${NEVER}`,
  `2026-12-01T00:00:00.000000Z|2026-13-01T00:00:00.000000Z|${NEVER}`,
  `9999-12-31T23:59:59.999999Z|9999-12-31T23:59:59.999999Z|${NEVER}`,
  null,
  1,
  [],
  {},
];
const ODD_NUMBERS = [-1, 0, 0.5, 3, 2 ** 31, 2 ** 53, 1e308, Number.NaN, null, "1"];

/** The same input with one thing in it replaced, for every thing in it. */
function* spoil(value: unknown): Generator {
  if (typeof value === "string") yield* ODD_TEXTS;
  else if (typeof value === "number") yield* ODD_NUMBERS;
  else if (typeof value === "boolean") yield* [!value, null, "true"];
  else if (Array.isArray(value)) {
    const items: unknown[] = value;
    yield* [null, [], [...items, ...items], Array.from({ length: 2000 }, () => items[0])];
    for (const [index, item] of items.entries())
      for (const odd of spoil(item)) yield items.with(index, odd);
  } else if (typeof value === "object" && value !== null) {
    yield* [null, {}];
    for (const [key, item] of Object.entries(value))
      for (const odd of spoil(item)) yield { ...value, [key]: odd };
  }
}

test("nothing a client sends makes the server fail", { timeout: 120_000 }, async () => {
  const list = newId();
  await world.as(ann).lists.create({ id: list, name: "Friends", description: "", private: false });
  const about = {
    person: { id: bob, handle: "bob" },
    post: await world.post(bob),
    poll: await world.post(bob),
    me: {
      handle: "ann",
      post: await world.post(ann),
      answer: await world.answer(bob, ann),
      list,
      draft: newId(),
    },
    uploads: await Promise.all(Array.from({ length: 4 }, async () => (await world.upload(ann)).id)),
  };
  const inputs = goodInputs(about);
  expect([...Object.keys(inputs), "live"].toSorted()).toEqual([...allRoutes().keys()].toSorted());

  const failures = new Map<string, unknown>();
  const attempt = async (viewer: string | null, route: string, input: unknown) => {
    try {
      await call(world.as(viewer), route, input);
    } catch (error) {
      if (!(error instanceof ORPCError) || error.status >= 500)
        failures.set(`${route}: ${String(error)}`, input);
    }
  };
  // Deleting the account would end the test early, and it only compares a text.
  delete inputs["me.remove"];
  for (const viewer of [ann, null])
    for (const [route, good] of Object.entries(inputs)) {
      const odd = [...spoil(good)];
      while (odd.length > 0)
        await Promise.all(odd.splice(0, 10).map((input) => attempt(viewer, route, input)));
    }
  expect(Object.fromEntries(failures)).toEqual({});
  await world.expectRightCounts();
});

const publishAll = async (posts: { id: string; parts: { text: string }[] }[]) => {
  for (const post of posts) await world.as(ann).posts.schedule({ ...post, dueAt: inDays(30) });
  while ((await world.publish()) > 0);
};

test("text comes back as it was written, whatever is in it", async () => {
  const texts = [
    "'; DROP TABLE users; --",
    "$1 ${ann} %s {{x}}",
    "<script>alert(1)</script> <img src=x onerror=alert(1)>",
    '\\ \\n \\u0000 \\" "quoted"',
    "Zalgo t\u0337e\u0338x\u0336t, \u202Eright to left\u202C, and \u{1F469}\u200D\u{1F680}",
    "null, undefined, NaN, true, [object Object]",
    "* & | ! ( ) : <-> '",
  ];
  const posts = texts.map((text) => ({ id: newId(), parts: [{ text }] }));
  await publishAll(posts);
  const { rows } = await world.as(bob).people.feed({ handle: "ann", tab: "posts" });
  const seen = rows.flatMap((row) => (row.kind === "post" ? row.post.parts[0]!.text : []));
  expect(seen.toSorted()).toEqual(texts.toSorted());
});

test("no text stops the publisher", { timeout: 60_000 }, async () => {
  // Links count as 23, so a post can be far longer than 280. Each word of these is kept twice.
  let count = 0;
  const word = () => {
    count++;
    return Array.from({ length: 4 }, (_, place) =>
      String.fromCodePoint(0x1ea1 + 2 * ((count >> (5 * place)) & 31)),
    ).join("");
  };
  const link = () => {
    const words = () => Array.from({ length: 87 }, word).join("-");
    return `a.co/${words()}/${words()}`;
  };
  const longest = Array.from({ length: 25 }, () => ({
    text: Array.from({ length: 11 }, link).join(" "),
  }));
  const letters = [0x20, 0x2d, 0x23, 0x40, 0x2e, 0x200d, 0x300, 0x61, 0x416, 0x5d0, 0x915, 0x4e00];
  const odd = Array.from({ length: 200 }, () => ({
    text: `x${String.fromCodePoint(
      ...Array.from({ length: 60 }, () => {
        const start = letters[Math.floor(Math.random() * letters.length)]!;
        return Math.random() < 0.5 ? start : start + Math.floor(Math.random() * 60);
      }),
    )}`,
  }));
  const posts = [longest, ...odd.map((part) => [part])].map((parts) => ({ id: newId(), parts }));
  await publishAll(posts);
  const { posts: published } = await world.as(bob).people.get({ handle: "ann" });
  expect(published).toBe(posts.length);
});

test("the biggest post there is: 25 parts with 20 photos", { timeout: 60_000 }, async () => {
  const files = async () => (await readdir(process.env.MEDIA_DIR!)).length;
  const before = await files();
  const parts = [];
  for (let index = 0; index < 25; index++) {
    const photos = await Promise.all(Array.from({ length: 20 }, () => world.upload(ann)));
    const media = photos.map(({ id }) => ({ id, alt: "What it shows. ".repeat(66) }));
    parts.push({ text: "x".repeat(280), media });
  }
  const id = newId();
  await publishAll([{ id, parts }]);
  const { rows } = await world.as(bob).feeds.list({ name: "for-you" });
  expect(rows).toMatchObject([{ post: { id } }]);
  const { post } = await world.as(bob).posts.get({ id });
  expect(post.parts.flatMap((part) => part.media)).toHaveLength(500);
  expect(await files()).toBe(before + 500);
  await world.as(ann).posts.remove({ id });
  expect(await files()).toBe(before);
});
