import { expect, type Page, test } from "@playwright/test";

import { open, postsOf, signIn } from "./people.ts";
import { as, goOut, rowOf, unique } from "./posts.ts";

test("after signing out, Back shows nothing of the person who left", async ({ context, page }) => {
  await signIn(context, "frangkli");
  await open(page, "/scheduled");
  await expect(page.getByRole("main").getByRole("article").first()).toBeVisible();
  await page.goto("/about");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fscheduled$/);
});

test("whatever the button counted comes first, also in For you", async ({ context, page }) => {
  await signIn(context, "frangkli");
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
  await signIn(context, "frangkli");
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
