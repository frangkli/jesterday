import { expect, type Page, test } from "@playwright/test";

import type { ScheduledItem } from "../src/shared/contract.ts";
import { complaintsOf, open, postsOf, signIn } from "./people.ts";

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
  await expect(plain.getByRole("heading", { level: 1 })).toHaveText(/goes out in a month/);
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
  await yourLine(page).fill("is it still snowing");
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

test("what is typed while the page still loads is not lost", async ({ page }) => {
  await page.route("**/assets/*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await yourLine(page).fill("quick fingers");
  // Only comes with the script.
  await expect(page.getByRole("button", { name: "Post", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Notifications" })).toBeAttached();
  await expect(yourLine(page)).toHaveValue("quick fingers");
});

test("a page of a post that waits or is gone says nothing about it", async ({ page, request }) => {
  await signIn(page.context(), "frangkli");
  const answer = await page.request.get("/api/v1/scheduled");
  const items: ScheduledItem[] = await answer.json();
  const waiting = items.find(({ what }) => what === "post")!.post;
  if ("gone" in waiting) throw new Error("Nothing waits in the sample data");
  const words = waiting.parts[0]!.text;
  const address = `/frangkli/post/${waiting.id}`;
  expect(await (await page.request.get(address)).text()).toContain(words);

  const nothing = await request.get("/frangkli/post/0000000000000000");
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
  const html = await (await request.get((await link.getAttribute("href"))!)).text();
  expect(html).toMatch(/<meta property="og:title" content="Dan Oyelaran \(@danoye\)"/);
  expect(html).toMatch(/<meta property="og:description" content="[^"]*Written [^"]+"/);
  const picture = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  const answer = await request.get(picture!);
  expect(answer.headers()["content-type"]).toMatch(/^image\//);
});

test("skipping a week tells what went out, and signing out reaches the other tab", async ({
  page,
  context,
}) => {
  await signIn(context, "kofimensah");
  // Skipping for real would make the sample data older with every run.
  await page.route("**/api/local", (route) =>
    route.request().postDataJSON()?.action === "skip"
      ? route.fulfill({ json: { mine: [], others: 3 } })
      : route.continue(),
  );
  const other = await context.newPage();
  await open(other, "/martaruiz");
  await open(page, "/");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Skip a week" }).click();
  const dialog = page.getByRole("dialog", { name: "7 days later" });
  await expect(dialog.getByText("3 posts by others went out.")).toBeVisible();
  await dialog.getByRole("button", { name: "Skip 7 more days" }).click();
  await expect(page.getByRole("dialog", { name: "14 days later" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(yourLine(page)).toBeVisible();
  await expect(other.getByRole("navigation").getByRole("link", { name: "Sign in" })).toBeVisible();
});
