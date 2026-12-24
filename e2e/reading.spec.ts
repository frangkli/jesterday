import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import pg from "pg";

import { newId } from "#/shared/id.ts";

import { open, postsOf, signIn } from "./people.ts";

/** Nobody else says exactly this. */
const unique = (words: string) => `${words} ${newId()}`;

async function send(request: APIRequestContext, method: string, path: string, data?: object) {
  const answer = await request.fetch(`/api/v1${path}`, { method, data });
  expect(answer.ok(), `${path}: ${await answer.text()}`).toBe(true);
}

/** Posts something and lets it go out now, which nobody can do on the site. */
async function goOut(context: BrowserContext, text: string, more: object = {}) {
  const id = newId();
  const dueAt = new Date(Date.now() + 8 * 86_400_000).toISOString();
  await send(context.request, "POST", "/posts", { id, parts: [{ text }], dueAt, ...more });
  const db = new pg.Client(process.env.DATABASE_URL);
  await db.connect();
  await db.query("UPDATE posts SET due_at = now() WHERE id = $1", [id]);
  await expect
    .poll(async () => {
      const { rows } = await db.query("SELECT published_at FROM posts WHERE id = $1", [id]);
      return rows[0].published_at;
    })
    .not.toBeNull();
  await db.end();
  return id;
}

/** Someone else, with cookies of their own. */
async function as(context: BrowserContext, handle: string) {
  const other = await context.browser()!.newContext({ baseURL: test.info().project.use.baseURL });
  await signIn(other, handle);
  return other;
}

const rowOf = (page: Page, id: string) => page.locator(`article[data-row][data-post="${id}"]`);
const choose = async (page: Page, id: string, button: string | RegExp, item: string | RegExp) => {
  await rowOf(page, id).getByRole("button", { name: button }).first().click();
  await page.getByRole("menuitem", { name: item }).click();
};
const selected = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest<HTMLElement>("[data-row]")?.dataset.post);

test.beforeEach(({ context }) => signIn(context, "frangkli"));

test("new posts wait at the top, and further down behind a button", async ({ page, context }) => {
  const marta = await as(context, "martaruiz");
  await goOut(marta, unique("Before anyone looks"));
  await open(page, "/?feed=following");
  const first = await postsOf(page).first().getAttribute("data-post");

  const one = await goOut(marta, unique("While they look"));
  // For a moment both are there, while one takes over from the other.
  const show = page.locator("[data-show-new]").first();
  await expect(show).toHaveText(/1 new post/);
  // Nothing moved in under the reader.
  expect(await postsOf(page).first().getAttribute("data-post")).toBe(first);
  await page.keyboard.press(".");
  await expect(postsOf(page).first()).toHaveAttribute("data-post", one);

  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
  const two = await goOut(marta, unique("While they are further down"));
  await expect(show).toBeInViewport();
  await show.click();
  await expect(postsOf(page).first()).toHaveAttribute("data-post", two);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await marta.close();
});

test("someone who comes back after hours finds what is new, and their place", async ({
  page,
  context,
}) => {
  const marta = await as(context, "martaruiz");
  await page.clock.install();
  await open(page, "/?feed=following");
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
  const place = await page.evaluate(() => scrollY);
  const turn = (isHidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);

  await turn(true);
  await page.clock.fastForward("03:00:00");
  await goOut(marta, unique("In the first hour"));
  await goOut(marta, unique("In the second hour"));
  await expect(page.locator("[data-show-new]")).toHaveCount(0);
  await turn(false);
  await expect(page.locator("[data-show-new]")).toHaveText(/2 new posts/);
  expect(await page.evaluate(() => scrollY)).toBe(place);
  await marta.close();
});

test("a post that is put away leaves a line that brings it back", async ({ page, context }) => {
  const yuki = await as(context, "yukitan");
  const older = await goOut(yuki, unique("The first of two"));
  const newer = await goOut(yuki, unique("The second of two"));
  await open(page, "/?feed=following");

  await choose(page, newer, "More", "Not interested");
  await expect(rowOf(page, newer)).toHaveCount(0);
  await page.getByRole("main").getByRole("button", { name: "Undo" }).click();
  await expect(rowOf(page, newer)).toBeVisible();

  // Muting takes the others along, and only one line says so.
  await choose(page, newer, "More", /^Mute @/);
  await expect(rowOf(page, newer)).toHaveCount(0);
  await expect(rowOf(page, older)).toHaveCount(0);
  await expect(page.getByText("Muted Yuki Tan")).toHaveCount(1);
  await page.getByRole("main").getByRole("button", { name: "Undo" }).click();
  await expect(rowOf(page, newer)).toBeVisible();
  await expect(rowOf(page, older)).toBeVisible();
  await yuki.close();
});

test("deleting says what it leaves behind, and then leaves that", async ({ page, context }) => {
  const words = unique("Something to regret");
  const id = await goOut(context, words);
  await open(page, "/?feed=following");
  await choose(page, id, "More", "Delete");
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Frank Li deleted something that was posted today.");
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(rowOf(page, id)).toHaveCount(0);
  await expect(
    page.getByText("You deleted something that was posted today.").first(),
  ).toBeVisible();

  await page.goto(`/frangkli/post/${id}`);
  await expect(page.getByRole("heading", { name: "This post was deleted" })).toBeVisible();
});

test("a repost waits, on the day it was given", async ({ page, context }) => {
  const tom = await as(context, "tomhale");
  const id = await goOut(tom, unique("Worth saying twice"));
  await open(page, "/?feed=following");
  const repost = rowOf(page, id).getByRole("button", { name: /repost/i });

  await choose(page, id, /^Repost/, "Repost on another day");
  await page.getByRole("option", { name: /^3 months/ }).click();
  await expect(repost).toHaveAccessibleName(/^Your repost goes out/);
  const day = /goes out (.+?)\. /.exec((await repost.getAttribute("aria-label"))!)![1]!;
  await repost.click();
  await expect(page.getByRole("menuitem", { name: /^Repost goes out/ })).toContainText(day);

  await page.getByRole("menuitem", { name: "Delete your repost" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "reposted but deleted something that was supposed to be reposted today.",
  );
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(repost).toHaveAccessibleName(/^Repost/);
  await tom.close();
});

test("one selection goes through a feed with the keyboard", async ({ page }) => {
  await open(page, "/");
  await page.keyboard.press("j");
  const one = await selected(page);
  await page.keyboard.press("j");
  const two = await selected(page);
  expect(two).not.toBe(one);
  await page.keyboard.press("k");
  expect(await selected(page)).toBe(one);

  await page.keyboard.press("t");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("j");
  expect(await selected(page)).toBe(two);

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/post/${two}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Post" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => selected(page)).toBe(two);

  // Scrolled out of sight, it starts again with what is on screen.
  await page.mouse.move(600, 500);
  for (let turn = 0; turn < 8; turn++) await page.mouse.wheel(0, 500);
  await expect(rowOf(page, two!)).not.toBeInViewport();
  let last = 0;
  await expect
    .poll(async () => {
      const before = last;
      last = await page.evaluate(() => scrollY);
      return last - before;
    })
    .toBe(0);
  await page.keyboard.press("j");
  await expect(page.locator("[data-row]:focus")).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(2000);

  await page.keyboard.press("g");
  await page.keyboard.press("n");
  await expect(page).toHaveURL(/\/notifications$/);
});

test("a reply opens at itself, with the conversation above it", async ({ page, context }) => {
  const root = await goOut(context, unique("The start of it"));
  let last = root;
  for (let step = 0; step < 6; step++) {
    const id = newId();
    await send(context.request, "POST", `/posts/${last}/replies`, {
      postId: last,
      id,
      text: `Step ${step}`,
    });
    last = id;
  }
  const main = page.locator(`article[data-post="${last}"]:not([data-row])`);
  const topOf = async () => (await main.boundingBox())!.y;

  // From a link, and it stays there when the page comes alive.
  await open(page, `/frangkli/post/${last}`);
  await expect.poll(topOf).toBeCloseTo(52, -1);
  await expect(page.getByText("The start of it")).not.toBeInViewport();
  await page.mouse.wheel(0, -4000);
  await expect(rowOf(page, root)).toBeInViewport();

  // And from another page.
  await open(page, `/frangkli/post/${root}`);
  await page.getByRole("button", { name: /more repl/ }).click();
  await expect(page.getByText("Step 5")).toHaveCount(0);
  await rowOf(page, root).or(page.getByText("Step 0")).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Reply" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(20);
});

test("a photo goes back to its place, and the keyboard with it", async ({ page }) => {
  await open(page, "/danoye");
  const photo = page.getByRole("button", { name: /^Open photo/ });
  await photo.nth(0).click();
  const viewer = page.getByRole("dialog", { name: /./ });
  await expect(viewer.getByRole("complementary", { name: "The post" })).toBeVisible();

  // Closer and back again, without leaving.
  const shown = viewer.locator("img[data-undo]").first();
  const width = async () => (await shown.boundingBox())!.width;
  let before = 0;
  await expect
    .poll(async () => {
      const last = before;
      before = await width();
      return before - last;
    })
    .toBe(0);
  await page.keyboard.press("+");
  await expect.poll(width).toBeGreaterThan(before * 1.4);
  await page.keyboard.press("-");
  await expect.poll(width).toBeCloseTo(before, 0);

  const box = viewer.getByRole("textbox", { name: "Your reply" });
  await box.fill("not yet");
  await page.keyboard.press("Escape");
  await expect(box).not.toBeFocused();
  await expect(viewer).toBeVisible();
  await box.fill("");
  await box.blur();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(photo.nth(0)).toBeFocused();
});

test("a video plays by itself while it is on screen, without sound", async ({ page, browser }) => {
  const state = () =>
    page.locator("video").evaluate((video: HTMLVideoElement) => [video.paused, video.muted]);
  await open(page, "/search?q=between+boat+six");
  await expect.poll(state).toEqual([false, true]);
  await page.locator("video").hover();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(await state()).toEqual([true, true]);

  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    reducedMotion: "reduce",
  });
  const still = await context.newPage();
  await open(still, "/search?q=between+boat+six");
  await still.getByRole("button", { name: /^Play video/ }).click();
  await expect
    .poll(() => still.locator("video").evaluate((video: HTMLVideoElement) => video.paused))
    .toBe(false);
  await context.close();
});

test("a sensitive photo stays covered until someone asks, also by its own address", async ({
  page,
}) => {
  await open(page, "/search?q=gutting+day");
  const post = postsOf(page).filter({ hasText: "marked as sensitive" });
  const photo = page.getByRole("button", { name: /^Open photo/ });
  await expect(post).toBeVisible();
  await expect(photo).toHaveCount(0);

  const address = await post
    .getByRole("link")
    .filter({ has: page.locator("time") })
    .getAttribute("href");
  await open(page, `${address}/photo/1`);
  await expect(page).toHaveURL(new RegExp(`${address}$`));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await photo.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("signed out, everything can be read and acting leads to the sign-in page and back", async ({
  page,
  context,
}) => {
  const id = await goOut(context, unique("For everyone"));
  await context.clearCookies();
  await open(page, `/frangkli/post/${id}`);
  await page.getByRole("main").getByRole("button", { name: /^Like/ }).click();
  await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=.*${id}`));
});

test("only its author can open a post that waits, and only to delete it", async ({
  page,
  context,
}) => {
  const id = newId();
  const dueAt = new Date(Date.now() + 40 * 86_400_000).toISOString();
  const parts = [{ text: unique("Not yet") }];
  await send(context.request, "POST", "/posts", { id, parts, dueAt });
  await open(page, `/frangkli/post/${id}`);
  const main = page.getByRole("main");
  await expect(main.getByText(/^Goes out/)).toBeVisible();
  await expect(main.getByRole("button", { name: /^(Like|Repost|Reply)/ })).toHaveCount(0);

  await main.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "posted but deleted something that was supposed to be posted today.",
  );
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

  const marta = await as(context, "martaruiz");
  const theirs = await marta.newPage();
  await theirs.goto(`/frangkli/post/${id}`);
  await expect(theirs.getByRole("heading", { name: "This page doesn’t exist" })).toBeVisible();
  await marta.close();
});
