import path from "node:path";

import { devices, expect, type Page, test } from "@playwright/test";

import type { ScheduledItem } from "../src/shared/contract.ts";
import { complaintsOf, open, postsOf, signIn, steady } from "./people.ts";
import { makeDue } from "./posts.ts";

const photo = (name: string) => path.join(import.meta.dirname, "../sample/photos", name);
/** Nobody else says exactly this. */
const unique = (words: string) => `${words} ${Date.now().toString(36)}`;

test.beforeEach(({ context }) => signIn(context, "remy"));

/** The composer in the feed, once the real one is there. */
async function write(page: Page, words: string) {
  const field = page.getByRole("textbox", { name: "Write a post" });
  await field.click();
  await field.pressSequentially(words);
}
const post = (page: Page) => page.getByRole("button", { name: "Post", exact: true }).click();
/** The page is ahead of the server, which has the post once this is said. */
const untilPosted = (page: Page, words: string) =>
  expect(
    page.getByRole("dialog", { name: /^Goes out .* at/ }).filter({ hasText: words }),
  ).toBeVisible();
const waiting = (page: Page, words: string) =>
  page.getByRole("main").getByRole("article", { name: words });

test("a typed date decides when a post goes out", async ({ page }) => {
  await open(page, "/");
  const complaints = complaintsOf(page);
  const words = unique("Six weeks from now");
  const count = page.getByRole("link", { name: /^Scheduled/ }).first();
  const before = Number((await count.innerText()).match(/\d+/)?.[0] ?? 0);

  await write(page, words);
  await page.keyboard.press("Control+.");
  await page.keyboard.type("in 6 weeks");
  const day = await page.getByRole("option", { name: "In 6 weeks" }).innerText();
  await page.keyboard.press("Enter");
  // The keyboard is back in the text.
  await expect(page.getByRole("textbox", { name: "Write a post" })).toBeFocused();
  await page.keyboard.press("Control+Enter");

  const said = page.getByRole("dialog", { name: /^Goes out/ });
  await expect(said).toContainText(day.split("\n").at(-1)!);
  await expect(count).toContainText(String(before + 1));
  await said.getByRole("button", { name: "View" }).click();
  await expect(page).toHaveURL(/\/scheduled$/);
  await expect(waiting(page, words)).toContainText("in 6 weeks");
  expect(complaints).toEqual([]);
});

test("a thread with photos, in the order they were put in", async ({ page }) => {
  await open(page, "/");
  const words = unique("Two parts");
  await write(page, words);
  await page.getByRole("button", { name: "Add another part" }).click();
  await page.getByRole("textbox", { name: "Part 2" }).pressSequentially("The second one");
  await page
    .locator("[data-composer=inline] input[type=file]")
    .setInputFiles([photo("door.webp"), photo("coffee.webp")]);
  // It waits until they are there.
  await expect(page.getByRole("button", { name: /^Photo 1 of 2/ })).toBeVisible();
  await page.getByRole("button", { name: /^Photo 1 of 2/ }).press("ArrowRight");
  await page.getByRole("button", { name: /^Photo 1 of 2/ }).click();
  await page.getByRole("textbox", { name: /can’t see the photo/ }).fill("A cup of coffee");
  await page.getByRole("button", { name: "Done" }).click();
  await post(page);
  await page.getByRole("button", { name: "View" }).click();

  const row = waiting(page, words);
  await expect(row).toContainText("1 more part");
  await row.getByText(words).click();
  await expect(page.getByRole("heading", { level: 1, name: "Post" })).toBeVisible();
  await expect(page.getByRole("main").getByText("The second one")).toBeVisible();
  const photos = page.getByRole("main").getByRole("button", { name: /^Open photo/ });
  await expect(photos).toHaveCount(2);
  await expect(photos.first()).toHaveAccessibleName(/A cup of coffee/);
  // There is no way to change it. The only thing left is to delete it.
  await expect(page.getByRole("main").getByRole("button", { name: "Delete" })).toBeVisible();
});

test("a photo that is pulled away quickly stays in its row, and in its new place", async ({
  page,
}) => {
  await open(page, "/");
  await write(page, unique("Two photos"));
  await page
    .locator("[data-composer=inline] input[type=file]")
    .setInputFiles([photo("door.webp"), photo("coffee.webp")]);
  const photos = page.locator("[data-composer=inline] li[data-key]");
  await expect(photos).toHaveCount(2);
  const key = (await photos.first().getAttribute("data-key"))!;
  await photos.first().hover();
  await page.mouse.down();
  await page.mouse.move(1270, 300, { steps: 4 });
  // The one in hand doesn't make the page wider.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(1280);
  await page.mouse.up();
  await expect(photos.last()).toHaveAttribute("data-key", key);
  await expect(page.locator(".cursor-grabbing")).toHaveCount(0);
});

test("every part that was taken out can be brought back for a while", async ({ page }) => {
  await open(page, "/");
  await write(page, "one");
  for (const words of ["two", "three"]) {
    await page.getByRole("button", { name: "Add another part" }).click();
    await page.keyboard.type(words);
  }
  const parts = page.getByRole("textbox", { name: /^(Write a post|Part \d)$/ });
  for (const left of [2, 1]) {
    // With keys, because a second click in the same place would count as part of the first.
    await page.getByRole("button", { name: "Remove part 2" }).press("Enter");
    await expect(parts).toHaveCount(left);
  }
  // Each comes back to its own place, also when the first to go is the first to return.
  const undo = page.locator("[data-toast]").getByRole("button", { name: "Undo" });
  await expect(undo).toHaveCount(2);
  await undo.last().press("Enter");
  await expect(undo).toHaveCount(1);
  await undo.press("Enter");
  for (const [index, words] of ["one", "two", "three"].entries())
    await expect(parts.nth(index)).toHaveValue(words);
});

test("Enter puts in who was typed, however fast", async ({ page }) => {
  await open(page, "/");
  await write(page, "@d");
  const first = page.getByRole("option").first();
  await expect(first).toContainText("@danoye");
  await page.keyboard.type("evc");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue("@devchatterjee ");
});

test("a poll goes out with its answers", async ({ page }) => {
  await open(page, "/");
  const words = unique("Tea or coffee?");
  await write(page, words);
  await page.getByRole("button", { name: "Add a poll" }).click();
  const button = page.getByRole("button", { name: "Post", exact: true });
  await expect(button).toBeDisabled();
  // Once it is open nothing is cut off, down to the lower edge of its last button.
  const isWhole = () =>
    page.getByRole("button", { name: /^Open for/ }).evaluate((element) => {
      const { left, bottom } = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(left + 20, bottom - 2));
    });
  await expect.poll(isWhole).toBe(true);
  await expect(page.getByRole("textbox", { name: "Answer 1" })).toBeFocused();
  await page.keyboard.type("Tea");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText("A poll needs two answers")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Answer 2" })).toBeFocused();
  await page.keyboard.type("Coffee");
  await page.getByRole("button", { name: "Add an answer" }).click();
  await page.keyboard.type("Neither");
  await button.click();
  await page.getByRole("button", { name: "View" }).click();
  await expect(waiting(page, words)).toContainText("Poll: Tea, Coffee, Neither");
});

test("a draft survives a reload, and waits in the account when asked to", async ({ page }) => {
  await open(page, "/saved");
  const words = unique("Not finished yet");
  await page.keyboard.press("n");
  await page.getByRole("textbox", { name: "Write a post" }).pressSequentially(words);
  await page
    .locator("[data-composer=dialog] input[type=file]")
    .setInputFiles([photo("bench.webp")]);
  const tile = page.getByRole("button", { name: /^Photo\./ });
  await expect(tile).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);

  await open(page, "/");
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue(words);
  await expect(tile).toBeVisible();

  await open(page, "/saved");
  await page.keyboard.press("n");
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue(words);
  await page.keyboard.press("Escape");
  await page.getByRole("alertdialog").getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "View" }).click();
  const drafts = page.getByRole("dialog", { name: "Drafts" });
  await expect(drafts.getByRole("button", { name: words })).toContainText("1 photo");
  await drafts.getByRole("button", { name: words }).click();
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue(words);

  // Posting takes it out of the drafts.
  await post(page);
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveCount(0);
  await untilPosted(page, words);
  await open(page, "/scheduled");
  await expect(waiting(page, words)).toBeVisible();
  await page.getByRole("button", { name: "Drafts" }).click();
  await expect(drafts).toBeVisible();
  await expect(drafts.getByRole("button", { name: "Delete this draft" }).first()).toBeVisible();
  await expect(drafts.getByRole("button", { name: words })).toHaveCount(0);
});

test("two tabs each have a draft of their own", async ({ page, context }) => {
  await open(page, "/");
  const [mine, theirs] = [unique("In the first tab"), unique("In the second tab")];
  await write(page, mine);
  const second = await context.newPage();
  await open(second, "/");
  await expect(second.getByRole("textbox", { name: "Write a post" })).toHaveValue("");
  await write(second, theirs);
  await page.reload();
  await second.reload();
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue(mine);
  await expect(second.getByRole("textbox", { name: "Write a post" })).toHaveValue(theirs);
  // What a closed tab leaves behind can be deleted, and that can be undone.
  await second.close();
  await open(page, "/scheduled");
  await page.getByRole("button", { name: "Drafts" }).click();
  const left = page.getByRole("dialog", { name: "Drafts" }).getByRole("button", { name: theirs });
  await expect(left).toContainText("Only on this device");
  await left.locator("..").getByRole("button", { name: "Delete this draft" }).click();
  await expect(left).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(left).toBeVisible();
  // Then it goes to the next tab that is opened.
  const third = await context.newPage();
  await open(third, "/");
  await expect(third.getByRole("textbox", { name: "Write a post" })).toHaveValue(theirs);
});

test("what the server refuses comes back, and is never posted twice", async ({ page }) => {
  await open(page, "/");
  const words = unique("Only once");
  await page.route("**/api/v1/posts", (route) =>
    route.fulfill({
      status: 422,
      json: { defined: true, code: "TOO_MANY", status: 422, message: "You can have 500 waiting." },
    }),
  );
  await write(page, words);
  await post(page);
  await expect(page.getByText("You can have 500 waiting.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue(words);
  await page.unroute("**/api/v1/posts");

  // The answer gets lost on the way, and it is sent again.
  await page.route(
    "**/api/v1/posts",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await post(page);
  await expect(page.getByText(/Check your connection/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue(words);
  await page.getByRole("button", { name: "Post", exact: true }).dblclick();
  await untilPosted(page, words);
  await open(page, "/scheduled");
  await expect(waiting(page, words)).toHaveCount(1);
});

test("a reply is out at once, comes back when no answer does, and is never there twice", async ({
  page,
}) => {
  await open(page, "/kofimensah");
  const card = postsOf(page).first();
  const reply = card.getByRole("button", { name: /^Reply/ });
  await reply.click();
  const dialog = page.getByRole("dialog", { name: "Reply" });
  const words = unique("Right away");
  await dialog.getByRole("textbox", { name: "Your reply" }).pressSequentially(words);
  await dialog.locator("input[type=file]").setInputFiles([photo("coffee.webp")]);
  // It gets there, and only the answer is lost.
  await page.route(
    "**/replies",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await dialog.getByRole("button", { name: "Reply now" }).click();
  await expect(page.getByText("Your reply didn’t go out. Check your connection.")).toBeVisible();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(dialog.getByRole("textbox", { name: "Your reply" })).toHaveValue(words);
  await expect(dialog.getByRole("button", { name: /^Photo\./ })).toBeVisible();

  await dialog.getByRole("button", { name: "Reply now" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "View" }).click();
  const answers = page.getByRole("region", { name: "Replies" }).getByText(words);
  await expect(answers).toBeVisible();
  await page.reload();
  await expect(answers).toHaveCount(1);
});

test("a video is shown at once, and goes out as one", async ({ page }) => {
  await open(page, "/");
  const words = unique("Seen from the bridge");
  await write(page, words);
  await page
    .locator("[data-composer=inline] input[type=file]")
    .setInputFiles(path.join(import.meta.dirname, "../sample/clips/canal.mp4"));
  await expect(page.getByRole("button", { name: /^Video\./ })).toBeVisible();
  // How long it is comes with the upload.
  await expect(page.locator("[data-composer=inline]").getByText("0:09")).toBeVisible();
  await post(page);
  await page.getByRole("button", { name: "View" }).click();
  await expect(
    waiting(page, words).getByRole("button", { name: /^(Play|Open) video/ }),
  ).toBeVisible();
});

test("the link of a post becomes a quote of it, and a link again when it is taken out", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/kofimensah");
  const link = await postsOf(page)
    .first()
    .locator("a[href*='/post/']")
    .first()
    .evaluate((element: HTMLAnchorElement) => element.href);
  await page.keyboard.press("n");
  const field = page.getByRole("textbox", { name: "Write a post" });
  await field.pressSequentially("Read this ");
  await page.evaluate((text) => navigator.clipboard.writeText(text), link);
  await page.keyboard.press("Control+v");
  const quote = page.getByRole("dialog", { name: "Quote" });
  await expect(quote.getByText("Kofi Mensah")).toBeVisible();
  await expect(field).toHaveValue("Read this ");
  await quote.getByRole("button", { name: "Remove the quote" }).click();
  await expect(page.getByRole("dialog", { name: "New post" })).toBeVisible();
  await expect(field).toHaveValue(`Read this ${link}`);
  await expect(field).toBeFocused();
});

test("closing a reply goes back to the post it was for", async ({ page }) => {
  await open(page, "/");
  // The composer had the keyboard before, and must not get it back.
  for (const key of ["n", "Control+.", "Escape", "Escape", "j", "j", "r"])
    await page.keyboard.press(key);
  await expect(page.getByRole("textbox", { name: "Your reply" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(postsOf(page).nth(1)).toBeFocused();
  await page.keyboard.press("j");
  await expect(postsOf(page).nth(2)).toBeFocused();
});

test("the date sheet stays under the finger that pulls it, and goes on from there", async ({
  browser,
  baseURL,
}) => {
  const phone = await browser.newContext({ ...devices["iPhone 15"], baseURL });
  await signIn(phone, "remy");
  const page = await phone.newPage();
  await open(page, "/");
  await page.getByRole("button", { name: "New post" }).tap();
  await page.getByRole("button", { name: /^Goes out/ }).tap();
  const sheet = page.getByRole("dialog", { name: "When it goes out" });
  const topOf = () => sheet.evaluate((element) => element.getBoundingClientRect().top);
  await sheet.evaluate((element) =>
    Promise.all(element.getAnimations().map((one) => one.finished)),
  );
  const top = await topOf();
  const finger = await phone.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
    finger.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y === undefined ? [] : [{ x: 190, y }],
    });
  await touch("touchStart", top + 8);
  for (let by = 10; by <= 100; by += 10) await touch("touchMove", top + 8 + by);
  // It takes a few pixels to tell a pull from a tap.
  const SLACK = 20;
  await expect.poll(async () => (await topOf()) - top).toBeGreaterThanOrEqual(100 - SLACK);
  const pulled = (await topOf()) - top;
  expect(pulled).toBeLessThanOrEqual(100);
  await sheet.evaluate((element) => {
    const tops: number[] = [];
    const look = () => {
      tops.push(element.getBoundingClientRect().top);
      if (tops.length < 5) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    Object.assign(window, { tops });
  });
  await touch("touchEnd");
  await expect.poll(topOf).toBe(top);
  const tops = await page.evaluate(() => Reflect.get(window, "tops"));
  // No frame is far from the one before it.
  for (const [index, now] of tops.entries())
    expect(Math.abs(now - (tops[index - 1] ?? top + pulled))).toBeLessThan(40);
  await phone.close();
});

test("words shared from another app are in the composer", async ({ page }) => {
  await open(page, "/compose?text=Read%20this&url=https%3A%2F%2Fexample.com%2Fa");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("textbox", { name: "Write a post" }).last()).toHaveValue(
    "Read this\nhttps://example.com/a",
  );
});

test("a deleted post leaves a note on its day, and the others arrive", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const follower = await browser.newContext({ baseURL });
  await signIn(follower, "lenapark");
  const { id } = await (await follower.request.get("/api/v1/people/remy")).json();
  const answer = await follower.request.put(`/api/v1/people/${id}/follow`, { data: { on: true } });
  expect(answer.ok()).toBe(true);
  const theirs = await follower.newPage();
  const notes = theirs.getByText(/Remy Castell posted but deleted/);
  await open(theirs, "/?feed=following");
  const notesBefore = await steady(() => notes.count());
  const [kept, deleted] = [unique("This one arrives"), unique("This one doesn’t")];
  await open(page, "/");
  for (const words of [kept, deleted]) {
    await write(page, words);
    await post(page);
    await expect(page.getByRole("textbox", { name: "Write a post" })).toHaveValue("");
    await untilPosted(page, words);
  }
  const items: ScheduledItem[] = await (await context.request.get("/api/v1/scheduled")).json();
  const both = items.filter(
    (item) => "parts" in item.post && [kept, deleted].includes(item.post.parts[0]!.text),
  );
  expect(both).toHaveLength(2);
  await open(page, "/scheduled");
  const row = waiting(page, deleted);
  await row.getByRole("button", { name: "Delete this post" }).click();
  const asked = page.getByRole("alertdialog");
  await expect(asked).toContainText(/deleted something that was supposed to be posted today/);
  await asked.getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
  await expect(waiting(page, kept)).toBeVisible();

  // Until then nobody can tell.
  await open(theirs, "/?feed=following");
  await expect(theirs.getByText(kept)).toHaveCount(0);
  await expect(notes).toHaveCount(notesBefore);

  await makeDue(...both.map((item) => item.id));
  await open(theirs, "/?feed=following");
  await expect(theirs.getByText(kept)).toBeVisible();
  await expect(theirs.getByText(deleted)).toHaveCount(0);
  await expect(notes.first()).toHaveText(
    /(something|things) that (was|were) supposed to be posted today/,
  );
  // It is out, so it no longer waits.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Scheduled" })).toBeVisible();
  await expect(waiting(page, kept)).toHaveCount(0);
  await follower.close();
});
