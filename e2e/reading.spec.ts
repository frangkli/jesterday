import { expect, type Page, test } from "@playwright/test";

import { newId } from "#/shared/id.ts";

import { open, postsOf, signIn } from "./people.ts";
import { as, choose, goOut, rowOf, send, unique } from "./posts.ts";

/** Turns the wheel, and waits until the page is still again. */
async function scroll(page: Page, by: number) {
  const top = () => page.evaluate(() => scrollY);
  let last = await top();
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, by);
  await expect.poll(top).not.toBe(last);
  await expect
    .poll(async () => {
      const before = last;
      last = await top();
      return last - before;
    })
    .toBe(0);
  return last;
}

const selected = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest<HTMLElement>("[data-row]")?.dataset.post);

test.beforeEach(({ context }) => signIn(context, "remy"));

test("new posts wait at the top, and further down behind a button", async ({ page, context }) => {
  const marta = await as(context, "martaruiz");
  await goOut(marta, unique("Before anyone looks"));
  await open(page, "/?feed=following");
  const first = await postsOf(page).first().getAttribute("data-post");

  const one = await goOut(marta, unique("While they look"));
  // For a moment both are there, while one takes over from the other.
  const show = page.locator("[data-show-new]").first();
  await expect(show).toHaveText(/new post/);
  // Nothing moved in under the reader.
  expect(await postsOf(page).first().getAttribute("data-post")).toBe(first);
  await page.keyboard.press(".");
  await expect(rowOf(page, one)).toBeInViewport();

  await scroll(page, 1000);
  const two = await goOut(marta, unique("While they are further down"));
  await expect(show).toBeInViewport();
  await show.click();
  await expect(rowOf(page, two)).toBeInViewport();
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
  const place = await scroll(page, 1500);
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
  await expect(page.locator("[data-show-new]")).toHaveText(/\d new posts/);
  expect(await page.evaluate(() => scrollY)).toBe(place);
  await marta.close();
});

test("the posts a feed gets later are drawn on the way to them", async ({ page }) => {
  await open(page, "/");
  const places = page.getByRole("main").locator("[data-key]");
  const first = await places.count();
  await scroll(page, 6000);
  await expect.poll(() => places.count()).toBeGreaterThan(first);
  // As tall as a post usually is, because it was never drawn.
  await expect(places.last()).toHaveCSS("height", "160px");
  await expect(places.last()).toBeEmpty();
  await places.nth(first + 1).scrollIntoViewIfNeeded();
  await expect(places.nth(first + 1).getByRole("article")).toBeInViewport();
});

test("a post that is put away leaves a line that brings it back", async ({ page, context }) => {
  const yuki = await as(context, "yukitan");
  const older = await goOut(yuki, unique("The first of two"));
  const newer = await goOut(yuki, unique("The second of two"));
  await open(page, "/?feed=following");

  // There is room for the line at once, and its words wait for the server.
  const arrived = Promise.withResolvers<void>();
  await page.route("**/hidden", async (route) => {
    await arrived.promise;
    await route.continue();
  });
  await choose(page, newer, "More", "Not interested");
  await expect(rowOf(page, newer)).toHaveCount(0);
  const line = page.getByText("You won’t see this post again").locator("..");
  await expect(line).toHaveCSS("opacity", "0");
  arrived.resolve();
  await expect(line).toHaveCSS("opacity", "1");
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
  await expect(question).toContainText("Remy Castell deleted something that was posted today.");
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(rowOf(page, id)).toHaveCount(0);
  await expect(
    page.getByText("You deleted something that was posted today.").first(),
  ).toBeVisible();
  // The page is ahead of the server, which has it once this is said.
  await expect(page.getByText("Deleted", { exact: true })).toBeVisible();

  await page.goto(`/remy/post/${id}`);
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
  await scroll(page, 4000);
  await expect(rowOf(page, two!)).not.toBeInViewport();
  await page.keyboard.press("j");
  await expect(page.locator("[data-row]:focus")).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(2000);

  await page.keyboard.press("g");
  await page.keyboard.press("n");
  await expect(page).toHaveURL(/\/notifications$/);
});

test("the keyboard goes along to the page that opens, and to the posts that are new", async ({
  page,
  context,
}) => {
  await open(page, "/");
  await page.getByRole("link", { name: /^Notifications/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tab", { name: "Notifications" })).toBeFocused();

  await open(page, "/");
  const marta = await as(context, "martaruiz");
  const id = await goOut(marta, unique("Read me first"));
  await page.locator("[data-show-new]").focus();
  await page.keyboard.press("Enter");
  await expect(rowOf(page, id)).toBeFocused();

  // After a click nothing shows where it is, so J begins there instead of going on to the next.
  const next = await goOut(marta, unique("And then me"));
  await page.locator("[data-show-new]").click();
  await expect(rowOf(page, next)).toBeFocused();
  await page.keyboard.press("j");
  await expect(page.locator("[data-row]:focus-visible")).toHaveAttribute("data-post", next);
  await marta.close();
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
  await open(page, `/remy/post/${last}`);
  await expect.poll(topOf).toBeCloseTo(52, -1);
  await expect(page.getByText("The start of it")).not.toBeInViewport();
  await page.mouse.wheel(0, -4000);
  await expect(rowOf(page, root)).toBeInViewport();

  // And from another page.
  await open(page, `/remy/post/${root}`);
  await page.getByRole("button", { name: /more repl/ }).click();
  await expect(page.getByText("Step 4")).toBeVisible();
  await page.getByText("Step 2").click();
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
  // Its buttons go again when the mouse rests.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await page.locator("video").hover();
    await page.getByRole("button", { name: "Pause", exact: true }).click({ timeout: 1000 });
  }).toPass();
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
  await open(page, `/remy/post/${id}`);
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
  await open(page, `/remy/post/${id}`);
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
  await theirs.goto(`/remy/post/${id}`);
  await expect(theirs.getByRole("heading", { name: "This page doesn’t exist" })).toBeVisible();
  await marta.close();
});

test("opening a photo leaves the page behind it where it is, before the post has come", async ({
  page,
}) => {
  await open(page, "/danoye");
  const photo = page.getByRole("button", { name: /^Open photo/ }).first();
  await photo.focus();
  const top = await page.evaluate(() => scrollY);
  expect(top).toBeGreaterThan(200);
  // The post and what is under it take their time.
  await page.route(/\/api\/v1\/posts\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  // By their tag, because a page behind a dialog has no roles.
  const rows = page.locator("main article[data-post]");
  const count = await rows.count();
  await page.keyboard.press("Enter");
  const beside = page.getByRole("complementary", { name: "The post" });
  await expect(beside.getByRole("article").first()).toBeVisible();
  expect(await rows.count()).toBe(count);
  await expect(beside.getByRole("textbox", { name: "Your reply" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(photo).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(top);
});

test("a quick pinch keeps a photo in the middle", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await open(page, "/danoye");
  await page
    .getByRole("button", { name: /^Open photo/ })
    .first()
    .tap();
  const shown = page.getByRole("dialog").locator("img[data-undo]").first();
  const place = async () => {
    const { x, width } = (await shown.boundingBox())!;
    return { middle: x + width / 2, width };
  };
  await expect.poll(async () => (await place()).width).toBeCloseTo(390, 0);

  const fingers = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", apart?: number) =>
    fingers.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: apart ? [-1, 1].map((side) => ({ x: 195 + (side * apart) / 2, y: 422 })) : [],
    });
  await touch("touchStart", 90);
  for (let apart = 100; apart <= 200; apart += 10) await touch("touchMove", apart);
  await touch("touchEnd");
  // A throw would have carried it off by now.
  await page.waitForTimeout(600);
  const { middle, width } = await place();
  expect(width).toBeGreaterThan(700);
  expect(Math.abs(middle - 195)).toBeLessThan(2);
  await context.close();
});

test("your own reply stays on top, wherever the server puts it", async ({ page, context }) => {
  const marta = await as(context, "martaruiz");
  const id = await goOut(marta, unique("Say something"));
  // Her own come before yours in this order.
  const theirs = newId();
  await send(marta.request, "POST", `/posts/${id}/replies`, { postId: id, id: theirs, text: "Hm" });
  await send(marta.request, "PUT", `/posts/${theirs}/like`, { on: true });
  await open(page, `/martaruiz/post/${id}`);
  const replies = page.getByRole("region", { name: "Replies" }).locator("article[data-row]");
  await expect(replies).toHaveCount(1);
  const answered = page.waitForResponse(/\/replies\?/);
  await page.getByRole("textbox", { name: "Your reply" }).fill("Mine");
  await page.getByRole("button", { name: "Reply now" }).click();
  await expect(replies.first()).toContainText("Mine");
  await answered;
  await expect(replies).toHaveCount(2);
  await expect(replies.first()).toContainText("Mine");
  await marta.close();
});

test("your answer to a reply stands under it, and someone else’s is counted there", async ({
  page,
  context,
}) => {
  const marta = await as(context, "martaruiz");
  const id = await goOut(marta, unique("Say something"));
  const [reply, theirs] = [newId(), newId()];
  const answer = (to: string, name: string, text: string) =>
    send(marta.request, "POST", `/posts/${to}/replies`, { postId: to, id: name, text });
  await answer(id, reply, "Hm");
  await open(page, `/martaruiz/post/${id}`);
  const replies = page.getByRole("region", { name: "Replies" });
  const rows = replies.locator("article[data-row]");
  const more = replies.getByRole("button", { name: "1 more reply" });
  const dialog = page.getByRole("dialog", { name: "Reply" });
  const say = async (to: string, words: string) => {
    await rowOf(page, to)
      .getByRole("button", { name: /^Reply/ })
      .click();
    await dialog.getByRole("textbox", { name: "Your reply" }).fill(words);
    await dialog.getByRole("button", { name: "Reply now" }).click();
  };

  // It gets there, and only the answer is lost. Sent again, it is still one.
  await page.route(
    "**/replies",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await say(reply, "Mine");
  await expect(more).toBeVisible();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await dialog.getByRole("button", { name: "Reply now" }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.last()).toContainText("Mine");
  await expect(more).toHaveCount(0);

  await answer(reply, theirs, "Theirs");
  await more.click();
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("Mine");
  await expect(rows.last()).toContainText("Theirs");

  // Taking yours away leaves theirs, and nothing to press.
  await rows.nth(1).getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.last()).toContainText("Theirs");
  await expect(replies.getByText("This post was deleted")).toHaveCount(0);

  // What you said to something that is deleted stays, and so does its place.
  const said = page.waitForResponse("**/replies");
  await say(theirs, "Mine to that");
  await expect(rows).toHaveCount(3);
  await said;
  await send(marta.request, "DELETE", `/posts/${theirs}`);
  await expect(replies.getByText("This post was deleted")).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(rows.last()).toContainText("Mine to that");
  await marta.close();
});

test("whoever started a conversation can hide a reply in it", async ({ page, context }) => {
  const marta = await as(context, "martaruiz");
  const id = await goOut(context, unique("What do you think"));
  const reply = newId();
  await send(marta.request, "POST", `/posts/${id}/replies`, { postId: id, id: reply, text: "Meh" });
  await open(page, `/remy/post/${id}`);
  await choose(page, reply, "More", "Hide reply");
  await expect(page.getByText("You hid this reply")).toBeVisible();
  await expect(rowOf(page, reply)).toHaveCount(0);

  const theirs = await marta.newPage();
  await open(theirs, `/remy/post/${id}`);
  await expect(rowOf(theirs, reply)).toHaveCount(0);
  await theirs.getByRole("button", { name: "1 hidden reply" }).click();
  await expect(rowOf(theirs, reply)).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rowOf(page, reply)).toBeVisible();
  await marta.close();
});

test("words under a post that is deleted meanwhile can still be copied", async ({
  page,
  context,
}) => {
  const marta = await as(context, "martaruiz");
  const id = await goOut(marta, unique("Not for long"));
  await open(page, `/martaruiz/post/${id}`);
  await page.getByRole("textbox", { name: "Your reply" }).fill("I was still writing");
  await send(marta.request, "DELETE", `/posts/${id}`);
  await expect(page.getByText("This post was deleted.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Your reply" })).toContainText(
    "I was still writing",
  );
  await expect(page.getByRole("button", { name: "Copy" })).toBeVisible();
  await marta.close();
});

test("Back closes a menu and nothing else", async ({ page }) => {
  await open(page, "/saved");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await postsOf(page).nth(1).getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/saved$/);
});

test("a handle in a line of Arabic keeps its @ in front, in a post and in its quote", async ({
  page,
  context,
}) => {
  const quoteId = await goOut(context, unique("صباح الخير يا @kofimensah كيف حالك"));
  const id = await goOut(context, unique("شكرا @kofimensah جدا"), { quoteId });
  await open(page, `/remy/post/${id}`);
  const starts = await page.evaluate(() => {
    const found = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    const lefts: number[][] = [];
    while (found.nextNode()) {
      const text = found.currentNode;
      const at = text.textContent!.indexOf("@kofimensah");
      if (at < 0) continue;
      const leftOf = (index: number) => {
        const range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + 1);
        return range.getBoundingClientRect().left;
      };
      lefts.push([leftOf(at), leftOf(at + 1)]);
    }
    return lefts;
  });
  expect(starts).toHaveLength(2);
  for (const [sign, letter] of starts) expect(sign).toBeLessThan(letter!);
});
