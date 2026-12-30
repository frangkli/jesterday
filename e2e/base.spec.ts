import { expect, type Locator, type Page, test } from "@playwright/test";

import { complaintsOf, open, postsOf, signIn } from "./people.ts";

declare global {
  interface Window {
    /** For the test of a phone that is too slow to draw what comes near. */
    isBusy?: boolean;
  }
}

test.beforeEach(({ context }) => signIn(context, "remy"));

test("the server writes the feed, without a script", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  await signIn(context, "remy");
  const page = await context.newPage();
  // What takes the server longer than a moment to find comes later, by a script.
  await expect(async () => {
    await page.goto("/");
    expect(await postsOf(page).count()).toBeGreaterThan(10);
  }).toPass();
  await expect(page.getByRole("heading", { name: "Going out next" })).toBeVisible();
  await context.close();
});

for (const timezoneId of ["America/Los_Angeles", "Pacific/Auckland"])
  test(`pages come alive without a complaint in ${timezoneId}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, timezoneId, colorScheme: "dark" });
    await signIn(context, "remy");
    const page = await context.newPage();
    const complaints = complaintsOf(page);
    await open(page, "/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const post = await postsOf(page).first().getAttribute("data-post");
    const author = await postsOf(page).first().getByRole("link").first().getAttribute("href");
    // The second time, the server knows the time zone too.
    for (const address of [
      `${author}/post/${post}`,
      "/martaruiz",
      "/notifications",
      "/scheduled",
      "/search?q=bread",
      "/",
    ])
      await open(page, address);
    expect(complaints).toEqual([]);
    await context.close();
  });

test("a like survives a reload, and one that fails goes back", async ({ page }) => {
  await open(page, "/");
  const like = postsOf(page)
    .first()
    .getByRole("button", { name: /^(Like|Unlike)/ });
  const before = await like.getAttribute("aria-label");
  const answer = page.waitForResponse("**/api/v1/posts/*/like");
  await like.click();
  await expect(like).not.toHaveAttribute("aria-label", before!);
  const after = await like.getAttribute("aria-label");
  await answer;
  await open(page, "/");
  await expect(like).toHaveAttribute("aria-label", after!);

  await page.route("**/api/v1/posts/*/like", (route) => route.abort());
  await like.click();
  await expect(page.getByText(/Check your connection/)).toBeVisible();
  await expect(like).toHaveAttribute("aria-label", after!);
});

/** A post on the screen, once the page stands still and all that is seen is drawn. */
async function findSeen(page: Page) {
  const look = () =>
    page.evaluate(() => {
      const seen = [...document.querySelectorAll("main [data-key]")].filter((row) => {
        const { top, bottom } = row.getBoundingClientRect();
        return bottom > 0 && top < innerHeight;
      });
      if (seen.some((row) => !row.firstElementChild)) return "";
      // The first words of a repost are who reposted it, and lead there.
      const row = seen.find(
        (one) => one.getBoundingClientRect().top > 100 && !one.textContent.includes("reposted"),
      );
      const id = row?.querySelector<HTMLElement>("article[data-post]")?.dataset.post;
      return id ? `${id} ${row?.getBoundingClientRect().top}` : "";
    });
  let last = "";
  await expect
    .poll(async () => {
      const before = await look();
      await page.waitForTimeout(150);
      last = await look();
      return last !== "" && last === before;
    })
    .toBe(true);
  return page.locator(`article[data-post="${last.split(" ")[0]}"]`).first();
}

/** As rows above it are drawn, the browser keeps it there to the nearest pixel, each time anew. */
const untilAt = (post: Locator, y: number) =>
  expect.poll(async () => (await post.boundingBox())?.y).toBeCloseTo(y, -1);

test("going back returns to the same place and the same post", async ({ page }) => {
  await open(page, "/");
  await page.mouse.move(600, 400);
  for (let step = 0; step < 12; step++) {
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(100);
  }
  const same = await findSeen(page);
  const before = await same.boundingBox();
  await same.locator("p").first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Post" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

  await page.goBack();
  await expect(same).toBeFocused();
  await untilAt(same, before!.y);
});

test("going back returns to the same place although rows above it were never drawn", async ({
  page,
}) => {
  // Rows are drawn as they come near, which a slow phone does late. Here those above what is seen
  // have to wait for as long as `isBusy`.
  await page.addInitScript(() => {
    window.isBusy = true;
    window.IntersectionObserver = class extends IntersectionObserver {
      constructor(tell: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        const tellOrWait: IntersectionObserverCallback = (entries, observer) => {
          const late = entries.filter(
            (entry) => window.isBusy && entry.boundingClientRect.bottom < 0,
          );
          if (late.length > 0) setTimeout(tellOrWait, 50, late, observer);
          tell(
            entries.filter((entry) => !late.includes(entry)),
            observer,
          );
        };
        super(tellOrWait, options);
      }
    };
  });
  await open(page, "/");
  const rows = page.getByRole("main").locator("[data-key]");
  const count = await rows.count();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => rows.count()).toBeGreaterThan(count);
  // Past all that has just come, which is as tall as a guess until it is drawn.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const same = await findSeen(page);
  const before = await same.boundingBox();
  await same.locator("p").first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Post" })).toBeVisible();

  await page.goBack();
  await expect(same).toBeFocused();
  await untilAt(same, before!.y);
  const holes = await rows.locator(":scope:empty").count();
  await page.evaluate(() => (window.isBusy = false));
  await expect.poll(() => rows.locator(":scope:empty").count()).toBeLessThan(holes);
  await untilAt(same, before!.y);
});

test("going back before the next page has come returns to the same place", async ({ page }) => {
  await open(page, "/kofimensah/replies");
  await page.evaluate(() => scrollTo(0, 900));
  const same = await findSeen(page);
  const before = await same.boundingBox();
  await page.route("**/api/v1/posts/**", () => {}); // None of them is answered.
  await same.locator("p[dir]").last().click();
  // What stands in for it is shorter.
  await expect(page.getByRole("status", { name: "Loading posts" }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(500);

  await page.goBack();
  await untilAt(same, before!.y);
});

test("Back closes what is open and never the page behind it", async ({ page }) => {
  await open(page, "/");
  const start = page.url();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(start);
  await expect(postsOf(page).first()).toBeVisible();

  // Closing it another way leaves nothing behind to go back to.
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => history.state.layers)).toBeUndefined();
});

test("a photo has an address of its own", async ({ page }) => {
  await open(page, "/danoye/media");
  await page
    .getByRole("button", { name: /^Open photo/ })
    .first()
    .click();
  const photo = page.getByRole("dialog");
  await expect(photo).toBeVisible();
  await expect(page).toHaveURL(/\/danoye\/post\/\w+\/photo\/1$/);
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/\/photo\/2$/);

  await page.reload();
  await expect(photo).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/danoye\/post\/\w+$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/danoye\/media$/);
});

test("what someone else does shows up by itself", async ({ page, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL });
  await signIn(other, "martaruiz");
  const theirs = await other.newPage();

  await open(page, "/kofimensah");
  const post = await postsOf(page).first().getAttribute("data-post");
  await open(page, `/kofimensah/post/${post}`);
  await open(theirs, `/kofimensah/post/${post}`);

  const words = `from the browser tests ${Date.now()}`;
  await theirs.getByRole("textbox", { name: "Your reply" }).fill(words);
  await theirs.keyboard.press("Control+Enter");
  const reply = page.getByRole("region", { name: "Replies" }).getByText(words);
  await expect(reply).toBeVisible();

  await theirs.getByRole("article", { name: words }).getByRole("button", { name: "More" }).click();
  await theirs.getByRole("menuitem", { name: "Delete" }).click();
  await theirs.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(theirs.getByText("Deleted", { exact: true })).toBeVisible();
  await expect(reply).toHaveCount(0);
  await other.close();
});
