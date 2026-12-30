import { existsSync, readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

import { complaintsOf, open, postsOf, signIn } from "./people.ts";
import { as, goOut, rowOf, unique } from "./posts.ts";

test("after signing out, Back shows nothing of the person who left", async ({ context, page }) => {
  await signIn(context, "remy");
  await open(page, "/scheduled");
  await expect(page.getByRole("main").getByRole("article").first()).toBeVisible();
  await page.goto("/about");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fscheduled$/);
});

test("signing out says so when it fails, also before there is a profile", async ({
  context,
  page,
}) => {
  const answer = await context.request.post("/api/local", { data: { action: "newcomer" } });
  expect(answer.ok()).toBe(true);
  await open(page, "/start");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You’re still signed in. Check your connection.")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
});

test("broken leftovers in the browser break no page, and nobody has to stay signed in", async ({
  context,
  page,
}) => {
  await signIn(context, "remy");
  await open(page, "/");
  const complaints = complaintsOf(page);
  const { person } = await (await context.request.get("/api/v1/me")).json();
  const post = postsOf(page).first();
  const id = await post.getAttribute("data-post");
  const address = await post.locator("a[href*='/post/']").first().getAttribute("href");
  await page.evaluate(
    ([mine, answered]) => {
      localStorage.setItem(`draft-1 ${mine} 0123456789abcdef`, '{"at":1,"dra');
      localStorage.setItem(`recent-searches ${mine}`, '[{"words":"bread"}]');
      sessionStorage.setItem(`reply-1 ${answered}`, '{"text":null}');
      sessionStorage.setItem("came-from", '{"hre');
    },
    [person.id, id],
  );
  await open(page, address!);
  await expect(page.getByRole("textbox", { name: "Your reply" })).toBeVisible();
  await open(page, "/search");
  await page.getByRole("main").getByLabel("Search").click();
  await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
  await open(page, "/");
  await page.getByRole("textbox", { name: "Write a post" }).fill("Hello");
  // After this the server refuses whatever the page was just asking for, which is no fault.
  expect(complaints).toEqual([]);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
});

test("whoever deleted their account and loses the connection can still sign out", async ({
  context,
  page,
}) => {
  await signIn(context, "ruthabara");
  await open(page, "/settings/account");
  await page.getByLabel(/^Type ruthabara/).fill("ruthabara");
  await page.route("/api/local", (route) => route.abort());
  await page.getByRole("button", { name: "Delete my account" }).click();
  const leave = page.getByRole("button", { name: "Sign out", exact: true });
  await expect(leave).toBeVisible();
  await page.unroute("/api/local");
  await leave.click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
});

test("a menu that is pressed before it is there opens once it is", async ({ context, page }) => {
  await signIn(context, "remy");
  await page.route(/\/member-overlays-/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto("/about");
  await page.getByRole("button", { name: "Your account" }).click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
});

test("a menu whose file didn’t come gets it later, and the others open meanwhile", async ({
  context,
  page,
}) => {
  await signIn(context, "remy");
  let isBroken = true;
  await page.route(/\/member-overlays-/, (route) => (isBroken ? route.abort() : route.continue()));
  await page.goto("/");
  const menu = page.getByRole("menu");
  const more = page.getByRole("button", { name: "More" }).first();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  // As long as a person's. It opens on the way down, and what follows must not count as another one.
  await more.click({ delay: 100 });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  isBroken = false;
  const account = page.getByRole("button", { name: "Your account" });
  await expect(account).toHaveAttribute("aria-expanded", "false");
  // The one that was opened and closed again stays closed, also a frame later.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve))),
  );
  await expect(menu).toHaveCount(0);
  await account.click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
});

test("whatever the button counted comes first, also in For you", async ({ context, page }) => {
  await signIn(context, "remy");
  await open(page, "/");
  const marta = await as(context, "martaruiz");
  const theirs = await goOut(marta, unique("Nobody has liked this yet"));
  const mine = await goOut(context, unique("Nor this, and it is mine"));
  await expect(page.locator("[data-show-new]").first()).toHaveText(/2 new posts/);
  await page.keyboard.press(".");
  await expect(postsOf(page).nth(0)).toHaveAttribute("data-post", mine);
  await expect(postsOf(page).nth(1)).toHaveAttribute("data-post", theirs);
  await marta.close();
});

test("your own page has the post as it goes out, and someone else’s offers it", async ({
  context,
  page,
}) => {
  await signIn(context, "samwhitlock");
  const marta = await as(context, "martaruiz");
  const theirs = await marta.newPage();
  await open(page, "/samwhitlock");
  await open(theirs, "/samwhitlock");
  const id = await goOut(context, unique("On its day"));
  await expect(rowOf(page, id)).toBeVisible();
  const show = theirs.locator("[data-show-new]");
  await expect(show).toHaveText(/1 new post/);
  await expect(rowOf(theirs, id)).toHaveCount(0);
  await show.click();
  await expect(rowOf(theirs, id)).toBeInViewport();
  await expect(show).toHaveCount(0);
  await marta.close();
});

test("another tab shows what you did in this one, and follows you to a new handle", async ({
  context,
  page,
}) => {
  await signIn(context, "tomhale");
  const other = await context.newPage();
  await open(page, "/");
  await open(other, "/");
  const id = (await postsOf(page).first().getAttribute("data-post"))!;
  const like = (where: Page) => rowOf(where, id).getByRole("button", { name: /^(Like|Unlike)/ });
  const before = await like(other).getAttribute("aria-label");
  expect(await like(page).getAttribute("aria-label")).toBe(before);
  await like(page).click();
  await expect(like(other)).not.toHaveAttribute("aria-label", before!);

  await open(other, "/tomhale/followers");
  const rename = (handle: string) => context.request.patch("/api/v1/me", { data: { handle } });
  expect((await rename("tom_hale")).ok()).toBe(true);
  await expect(other).toHaveURL(/\/tom_hale\/followers$/);
  expect((await rename("tomhale")).ok()).toBe(true);
  await expect(other).toHaveURL(/\/tomhale\/followers$/);
});

test("a draft goes along with who wrote it, and the next one finds nothing", async ({
  context,
  page,
}) => {
  await signIn(context, "samwhitlock");
  const words = unique("Only on this device");
  await open(page, "/search");
  await page.getByRole("main").getByRole("searchbox").fill("a secret");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/a\+secret$/);
  await page.getByRole("button", { name: "New post" }).first().click();
  await page.getByRole("dialog").getByRole("textbox").first().fill(words);
  await open(page, "/about");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  const left = await page.evaluate(() =>
    [localStorage, sessionStorage].map((kept) => JSON.stringify(kept)).join(),
  );
  expect(left).not.toContain(words);
  expect(left).not.toContain("a secret");

  await signIn(context, "samwhitlock");
  const answer = await context.request.get("/api/v1/drafts");
  expect(await answer.text()).toContain(words);
});

test("with storage blocked the page still comes alive", async ({ context, page }) => {
  await signIn(context, "remy");
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("Not allowed", "SecurityError");
        },
      });
  });
  await open(page, "/martaruiz");
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
});

test("each home feed keeps its place, and Home leads back to it", async ({ context, page }) => {
  await signIn(context, "remy");
  await open(page, "/");
  const top = () => page.evaluate(() => Math.round(scrollY));
  const scrollTo = async (y: number) => {
    // In steps, so that the rows on the way are there.
    for (let at = 0; at < y; at += 100) {
      await page.evaluate((to) => window.scrollTo(0, to), at);
      await page.waitForTimeout(5);
    }
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await expect.poll(top).toBe(y);
  };
  await scrollTo(3100);
  await page.getByRole("tab", { name: "Following" }).click();
  await expect.poll(top).toBe(0);
  await scrollTo(2300);
  await page.getByRole("tab", { name: "For you" }).click();
  await expect.poll(top).toBe(3100);
  await page.getByRole("tab", { name: "Following" }).click();
  await expect.poll(top).toBe(2300);

  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Saved" }).click();
  await expect.poll(top).toBe(0);
  await nav.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/feed=following$/);
  await expect.poll(top).toBe(2300);
  // Once more, and it goes to the top.
  await nav.getByRole("link", { name: "Home", exact: true }).click();
  await expect.poll(top).toBe(0);
  await expect(page).toHaveURL(/feed=following$/);
});

for (const hasPages of [true, false])
  test(`offline the site ${hasPages ? "goes on, page by page" : "stays, also without its other pages"}`, async ({
    context,
    page,
  }) => {
    await signIn(context, "remy");
    const asked: string[] = [];
    page.on("response", (answer) => asked.push(answer.url()));
    await open(page, "/");
    // The last ones that are fetched ahead of time.
    if (hasPages)
      for (const last of [/photo\._number/, /lightbox-viewer/])
        await expect.poll(() => asked.some((url) => last.test(url))).toBe(true);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Open photo" }).first().click();
    if (hasPages) {
      await expect(page).toHaveURL(/\/photo\/1$/);
      const close = page.getByRole("button", { name: "Close" });
      await expect(close).toBeVisible();
      await page.goBack();
      await expect(close).toHaveCount(0);
    } else await expect(page.getByText("The photo didn’t open.")).toBeVisible();
    await expect(page).toHaveURL("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    const words = page.getByRole("heading", { name: "You’re offline" });
    for (const name of ["Saved", "Profile", "Notifications"]) {
      await nav.getByRole("link", { name }).click();
      await expect(words).toBeVisible();
      await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
      await page.goBack();
      await expect(postsOf(page).first()).toBeVisible();
    }
    await nav.getByRole("link", { name: "Saved" }).click();
    await expect(words).toBeVisible();
    await context.setOffline(false);
    await expect(postsOf(page).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Saved" })).toBeVisible();
  });

test("larger text set in the browser reaches every word, and fits on a phone", async ({
  context,
  page,
}) => {
  await signIn(context, "remy");
  await page.setViewportSize({ width: 320, height: 640 });
  const browser = await context.newCDPSession(page);
  await browser.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  for (const address of ["/", "/kofimensah", "/notifications", "/search?q=bus", "/settings"]) {
    await open(page, address);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, address).toBe(320);
  }
  await open(page, "/kofimensah");
  await expect(postsOf(page).first().locator("p[dir]").first()).toHaveCSS("font-size", "30px");
});

/** In KB, as they are sent. */
const sizeOf = (scripts: string[]) => {
  const sizes = scripts.map((path) => {
    const file = `.output/public${path}`;
    // The smallest ones are not worth compressing.
    return readFileSync(existsSync(`${file}.br`) ? `${file}.br` : file).length;
  });
  return Math.round(sizes.reduce((sum, bytes) => sum + bytes, 0) / 1024);
};

/** Raise one only for something that is worth it to everyone who opens such a page. */
const MOST = [
  // All it takes to work, and what comes right after that because it only opens later. Not what other
  // pages need, which comes once nobody is waiting any more.
  { page: "the welcome page", who: null, address: "/", first: 171, all: 171 },
  { page: "a post", who: null, address: "", first: 259, all: 341 },
  // Here all other pages come after it.
  { page: "the home page", who: "remy", address: "/", first: 250, all: Number.POSITIVE_INFINITY },
];

for (const { page: name, who, address, first, all } of MOST)
  test(`${name} is sent little script`, async ({ context, page }) => {
    if (who) await signIn(context, who);
    // On a slow machine the time for what comes later is there before the page is. So it never comes.
    await page.addInitScript((later) => {
      const start = window.setTimeout;
      const startOrLeave = (run: () => void, ms = 0) => (ms < later ? start(run, ms) : 0);
      Object.assign(window, { setTimeout: startOrLeave });
    }, 2000);
    await open(page, "/martaruiz");
    const link = postsOf(page).first().locator('a[href*="/post/"]').first();
    const post = await link.getAttribute("href");
    const scripts = new Set<string>();
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.endsWith(".js")) scripts.add(pathname);
    });
    await open(page, address || post!);
    const sent = sizeOf([...scripts]);
    const html = await (await context.request.get(address || post!)).text();
    const named = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(
      ([, path]) => path!,
    );
    expect(named).not.toEqual([]);
    expect(sizeOf(named)).toBeLessThan(first);
    expect(sent).toBeLessThan(all);
  });
