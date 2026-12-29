import { expect, type Page, test } from "@playwright/test";

import type { ScheduledItem } from "../src/shared/contract.ts";
import { complaintsOf, open, postsOf, signIn, untilAlive } from "./people.ts";

const yourLine = (page: Page) => page.getByRole("textbox", { name: "Write something" });

test("the welcome page reads without a script, and comes alive without a complaint", async ({
  browser,
  baseURL,
  page,
}) => {
  const still = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const plain = await still.newPage();
  await plain.goto("/");
  await expect(plain).toHaveTitle("jesterday");
  await expect(plain.getByRole("heading", { level: 1 })).toHaveText(/People read it in a month/);
  await expect(plain.getByRole("listitem").nth(1)).toContainText(/^Written/);
  await still.close();

  const complaints = complaintsOf(page);
  await open(page, "/");
  await page.reload();
  await open(page, "/");
  expect(complaints).toEqual([]);
});

test("what someone writes before they sign up is in the composer afterwards", async ({ page }) => {
  await open(page, "/");
  // Anywhere in its line is a place to start writing, also far from the words.
  const line = (await page.getByRole("listitem").first().boundingBox())!;
  await page.mouse.click(line.x + line.width - 200, line.y + 20);
  await page.keyboard.type("is it still snowing");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Sign in to post it" })).toBeVisible();
  await expect(page.getByText("is it still snowing")).toBeVisible();
  // Changing your mind loses nothing.
  await page.goBack();
  await expect(yourLine(page)).toHaveValue("is it still snowing");
  await page.getByRole("button", { name: "Post", exact: true }).click();

  await page.getByRole("button", { name: "Someone new" }).click();
  await page.getByRole("textbox", { name: "Handle" }).fill(`new${Date.now() % 1e9}`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Newcomer");
  await page.getByRole("button", { name: "Continue" }).last().click();
  await expect(page.getByRole("heading", { name: "Follow a few people" })).toBeVisible();
  // Going away in the middle is the same as skipping the rest.
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Write a post" }).last()).toHaveValue(
    "is it still snowing",
  );
  await expect(page.getByText("Newcomer").first()).toBeAttached();
});

/** As on a slow connection: what makes the page work only comes with the function this returns. */
async function holdScripts(page: Page) {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/assets/*.js", async (route) => {
    await promise;
    await route.continue();
  });
  return resolve;
}

test("what is typed while the page still loads is not lost", async ({ page }) => {
  const letThrough = await holdScripts(page);
  await page.goto("/", { waitUntil: "commit" });
  await yourLine(page).fill("quick fingers");
  letThrough();
  // Only comes with the script.
  await expect(page.getByRole("button", { name: "Post", exact: true })).toBeVisible();
  await untilAlive(page);
  await expect(yourLine(page)).toHaveValue("quick fingers");
});

test("a like that comes before the page is alive still counts, and only once", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  const letThrough = await holdScripts(page);
  await page.goto("/kofimensah", { waitUntil: "commit" });
  const like = postsOf(page)
    .first()
    .getByRole("button", { name: /^(Like|Unlike)/ });
  const before = await like.getAttribute("aria-label");
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/like")) sent.push(request.method());
  });
  // Twice, because nothing seemed to happen.
  await like.click();
  await like.click();
  letThrough();
  await expect(like).not.toHaveAttribute("aria-label", before!);
  await expect(page.getByRole("region", { name: "Notifications" })).toBeAttached();
  expect(sent).toEqual(["PUT"]);
});

test("on a slow connection the scripts come first, and photos out of sight last", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  const asked = new Set<string>();
  page.on("request", (request) => asked.add(request.url()));
  const letThrough = await holdScripts(page);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // Start asks for them after everything else, unless we do it ourselves.
  const scripts = page.locator("link[rel=modulepreload]");
  await expect(scripts).not.toHaveCount(0);
  await expect(page.locator("link[rel=modulepreload][fetchpriority]")).toHaveCount(0);
  const photosOf = (rows: string) =>
    page
      .locator(`[data-key]${rows} [data-photo] img`)
      .evaluateAll((photos) =>
        photos.map((photo) => (photo instanceof HTMLImageElement ? photo.src : "")),
      );
  const [inSight, below] = [await photosOf(":not([data-below])"), await photosOf("[data-below]")];
  await expect.poll(() => inSight.every((photo) => asked.has(photo))).toBe(true);
  expect(below.filter((photo) => asked.has(photo))).toEqual([]);
  letThrough();
  await expect.poll(() => below.some((photo) => asked.has(photo))).toBe(true);
});

test("a face further down a list doesn’t wait for the rest of the page", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  await holdScripts(page);
  await page.goto("/kofimensah/following", { waitUntil: "commit" });
  const face = page.locator("[data-below] img").first();
  await expect(face).toBeInViewport();
  await expect
    .poll(() => face.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .not.toBe(0);
});

test("what someone types before the composer opens is in it, and is no shortcut", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  const letThrough = await holdScripts(page);
  await page.goto("/compose?text=Well%2C", { waitUntil: "commit" });
  await expect(page.getByRole("main")).toBeVisible();
  // N opens the composer, and G and H together go home.
  await page.keyboard.type(" nothing");
  letThrough();
  const field = page.getByRole("textbox", { name: "Write a post" });
  await expect(field.last()).toBeFocused();
  await page.keyboard.type(" yet");
  await expect(field.last()).toHaveValue("Well, nothing yet");
});

test("a page of a post that waits or is gone says nothing about it", async ({ page, request }) => {
  await signIn(page.context(), "remy");
  const answer = await page.request.get("/api/v1/scheduled");
  const items: ScheduledItem[] = await answer.json();
  const waiting = items.find(({ what }) => what === "post")!.post;
  if ("gone" in waiting) throw new Error("Nothing waits in the sample data");
  const words = waiting.parts[0]!.text;
  const address = `/remy/post/${waiting.id}`;
  expect(await (await page.request.get(address)).text()).toContain(words);

  const nothing = await request.get("/remy/post/0000000000000000");
  const theirs = await request.get(address);
  expect([theirs.status(), nothing.status()]).toEqual([404, 404]);
  const html = await theirs.text();
  expect(html).not.toContain(words);
  expect(html).toContain('<meta property="og:title" content="jesterday"');
  // The same page as for an address that never existed, tags included.
  const head = (text: string) =>
    /<title>.*?<\/head>/s.exec(text)?.[0].replaceAll(/[-\da-f]{36}|\d+/g, "");
  expect(head(html)).toBe(head(await nothing.text()));
});

test("a post that is out tells other sites what it is", async ({ page, request }) => {
  await open(page, "/danoye");
  const link = postsOf(page).locator('a[href*="/danoye/post/"]').first();
  const address = (await link.getAttribute("href"))!;
  const html = await (await request.get(address)).text();
  expect(html).toMatch(/<meta property="og:title" content="Dan Oyelaran \(@danoye\)"/);
  expect(html).toMatch(/<meta property="og:description" content="[^"]*Written [^"]+"/);
  const picture = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  const answer = await request.get(picture!);
  expect(answer.headers()["content-type"]).toMatch(/^image\//);
  // However the handle was written, it leads to that one page.
  for (const handle of ["%40danoye", "%44anOye", "somebody"]) {
    const found = await request.get(address.replace("danoye", handle));
    expect(new URL(found.url()).pathname).toBe(address);
  }
});

test("signing out reaches the other tab", async ({ page, context }) => {
  await signIn(context, "kofimensah");
  const other = await context.newPage();
  await open(other, "/martaruiz");
  await open(page, "/");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(yourLine(page)).toBeVisible();
  await expect(other.getByRole("navigation").getByRole("link", { name: "Sign in" })).toBeVisible();
});
