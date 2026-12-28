import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { moderate } from "../scripts/moderate.ts";
import { createWorld, inDays, type World } from "./world.ts";

const SITE = "https://our.example.org";
let world: World;
let ann: string;
let bob: string;
let cat: string;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob, cat] = [
    await world.person("ann"),
    await world.person("bob"),
    await world.person("cat"),
  ];
});
const run = (...args: string[]) => moderate(world.db, SITE, args);

test("lists what was reported until it is dealt with", async () => {
  expect(await run("reports")).toBe("Nothing is reported.");
  const id = await world.post(ann, { text: "Buy\nmy \u001B[2Kbook" });
  await world.as(bob).posts.report({ id, reason: "spam" });
  await world.as(cat).posts.report({ id, reason: "spam" });
  await world.as(bob).people.report({ id: cat, reason: "impersonation" });
  const today = new Date().toISOString().slice(0, 10);
  const aboutCat = `${SITE}/cat
Reported for impersonation. The last time was on ${today}.
cat (@cat)`;
  expect(await run("reports")).toBe(`${SITE}/ann/post/${id}
Reported for spam (2). The last time was on ${today}.
ann (@ann) wrote: Buy my [2Kbook

${aboutCat}`);

  expect(await run("remove-post", `${SITE}/ann/post/${id}/photo/1`)).toContain("is gone");
  expect(await run("reports")).toBe(aboutCat);
  expect(await run("dismiss", "@Cat")).toBe("Its reports are gone.");
  expect(await run("dismiss", `${SITE}/cat`)).toBe("It wasn’t reported.");
  expect(await run("reports")).toBe("Nothing is reported.");
});

test("a removed post leaves the same note as one its author deleted", async () => {
  const id = await world.post(ann);
  await world.as(bob).people.follow({ id: ann, on: true });
  const feed = async () => (await world.as(bob).feeds.list({ name: "following" })).rows;
  expect(await feed()).toMatchObject([{ kind: "post", post: { id } }]);
  await run("remove-post", `/ann/post/${id}`);
  expect(await feed()).toMatchObject([
    { kind: "deleted", author: { handle: "ann" }, wasLive: true },
  ]);
  await expect(run("remove-post", `/ann/post/${id}`)).rejects.toThrow("This post was deleted.");
  await world.expectRightCounts();
});

test("never tells that a post is waiting", async () => {
  const { id } = await world
    .as(ann)
    .posts.schedule({ id: newId(), parts: [{ text: "Later" }], dueAt: inDays(30) });
  for (const address of [id, newId()])
    await expect(run("remove-post", `/ann/post/${address}`)).rejects.toThrow(
      "This post doesn’t exist.",
    );
  expect(await run("remove-person", "@ann")).toContain("has 0 posts and 0 followers");
  expect(await world.as(ann).scheduled.list()).toHaveLength(1);
});

test("removes a person only when it is meant", async () => {
  await world.post(ann);
  await world.as(ann).people.follow({ id: bob, on: true });
  expect(await run("remove-person", "ann")).toContain("remove-person @ann --sure");
  await expect(run("remove-person", "nobody", "--sure")).rejects.toThrow("doesn’t exist");
  expect(await run("remove-person", "ann", "--sure")).toBe(
    "@ann is gone, with everything they made.",
  );
  await expect(world.as(null).people.get({ handle: "ann" })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await world.expectRightCounts();
});

test("says what it can do when it isn’t told what to do", async () => {
  for (const args of [[], ["remove-post"], ["ban", "@ann"]])
    expect(await run(...args)).toContain("What you can do:");
});
