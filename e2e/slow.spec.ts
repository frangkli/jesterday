import net from "node:net";

import { expect, test } from "@playwright/test";

import { listenAnywhere } from "../test/port.ts";
import { startApp } from "./app.ts";
import { complaintsOf, open, postsOf, signIn, steady } from "./people.ts";
import { place } from "./place.ts";

/** Stands between the server and Postgres, and lets every question wait for so many milliseconds. */
async function startSlowDatabase(late: number) {
  const database = new URL(place.env.DATABASE_URL);
  const proxy = net.createServer((near) => {
    const far = net.connect(Number(database.port), database.hostname);
    near.on("data", (data) => setTimeout(() => far.write(data), late));
    far.pipe(near);
    for (const [one, other] of [
      [near, far],
      [far, near],
    ] as const)
      one.on("error", () => {}).on("close", () => other.destroy());
  });
  const url = new URL(database);
  url.host = `127.0.0.1:${await listenAnywhere(proxy)}`;
  return { url: url.href, close: () => proxy.close() };
}

test("a page is the same in the browser when the database is slow", async ({ context, page }) => {
  await signIn(context, "remy");
  await page.goto("/kofimensah");
  const post = await postsOf(page).first().getAttribute("data-post");
  await page.goto("/lists");
  const list = await page
    .getByRole("main")
    .getByRole("link", { name: /Allotment people/ })
    .first()
    .getAttribute("href");

  // The first HTML goes out before everything in it is there.
  const database = await startSlowDatabase(100);
  const app = await startApp(place.otherPort, { DATABASE_URL: database.url });
  try {
    const complaints = complaintsOf(page);
    for (const address of ["/", `/kofimensah/post/${post}`, `${list}/members`, "/scheduled"])
      await open(page, `http://localhost:${place.otherPort}${address}`);
    expect(complaints).toEqual([]);
  } finally {
    await app.stop();
    database.close();
  }
});

test("signing in leads back to the same place when the database is slow", async ({ page }) => {
  // The page is alive by then, and its posts are still to come.
  const database = await startSlowDatabase(60);
  const app = await startApp(place.otherPort, { DATABASE_URL: database.url });
  try {
    await open(page, `http://localhost:${place.otherPort}/martaruiz`);
    const post = postsOf(page).nth(4);
    await post.evaluate((row) => row.scrollIntoView({ block: "center" }));
    const top = () => page.evaluate(() => scrollY);
    const before = await steady(top);
    expect(before).toBeGreaterThan(500);
    await post.getByRole("button", { name: /^Like/ }).click();
    await page.getByRole("button", { name: /Remy Castell/ }).click();
    await expect(page).toHaveURL(/\/martaruiz$/);
    await expect.poll(top).toBe(before);
    expect(await steady(top)).toBe(before);
  } finally {
    await app.stop();
    database.close();
  }
});
