import { expect, test } from "@playwright/test";

import { open, postsOf, signIn } from "./people.ts";

const PHOTO = "sample/photos/fjord.jpg";

test("following is kept, and only offers to stop when you come back to it", async ({
  page,
  context,
}) => {
  await signIn(context, "oskarnowak");
  await open(page, "/elkevdb");
  const main = page.getByRole("main");
  const start = main.getByRole("button", { name: "Follow Elke Vandenberghe" });
  const stop = main.getByRole("button", { name: "Unfollow Elke Vandenberghe" });
  if (await stop.isVisible()) await stop.click();

  await start.click();
  await expect(stop).toHaveText("Following");
  await page.mouse.move(0, 0);
  await stop.hover();
  await expect(stop.getByText("Unfollow")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Loading" })).toHaveCount(0);

  await open(page, "/elkevdb");
  await stop.click();
  await expect(start).toBeVisible();
});

test("a new photo, name and handle show everywhere at once", async ({ page, context }) => {
  await signIn(context, "oskarnowak");
  await open(page, "/oskarnowak");
  await page.getByRole("button", { name: "Edit profile" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit profile" });
  await dialog.getByLabel("Change photo").setInputFiles(PHOTO);
  const position = dialog.getByRole("group", { name: /^Position of the picture/ });
  await position.hover();
  await page.mouse.wheel(0, -400);
  await expect(dialog.getByRole("slider")).not.toHaveValue("0");
  await dialog.getByRole("button", { name: "Use it" }).click();

  await dialog.getByLabel("Handle").fill("martaruiz");
  await expect(dialog.getByText("Someone else has that handle.")).toBeVisible();
  await dialog.getByLabel("Handle").fill("oskar_n");
  await dialog.getByLabel("Name").fill("Oskar N.");
  await dialog.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(/\/oskar_n$/);
  await expect(page.getByRole("heading", { level: 1, name: "Oskar N." })).toBeVisible();
  const avatars = page.locator("nav img, main article img").filter({ visible: true });
  const mine = await page
    .getByRole("button", { name: "Your account" })
    .locator("img")
    .getAttribute("src");
  expect(mine).toMatch(/^\/media\//);
  await expect(avatars.first()).toHaveAttribute("src", mine!);
  await expect(postsOf(page).first().getByText("Oskar N.").first()).toBeVisible();

  // As it was, for whoever runs this again.
  await page.getByRole("button", { name: "Edit profile" }).click();
  await dialog.getByLabel("Handle").fill("oskarnowak");
  await dialog.getByLabel("Name").fill("Oskar Nowak");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/oskarnowak$/);
});

test("what someone changed is not thrown away by a slip, not even by Back", async ({
  page,
  context,
}) => {
  await signIn(context, "oskarnowak");
  await open(page, "/oskarnowak");
  await page.getByRole("button", { name: "Edit profile" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit profile" });
  const question = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await dialog.getByLabel(/^Bio/).fill("Half a sentence");

  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Cancel" }).click();
  await page.goBack();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByLabel(/^Bio/)).toHaveValue("Half a sentence");

  // Cropping a photo is a step of its own, and leaving it ends only that.
  const photo = dialog.getByLabel("Change photo");
  const ways = [
    () => page.keyboard.press("Escape"),
    () => dialog.getByRole("button", { name: "Close" }).press("Escape"),
    () => page.goBack(),
  ];
  for (const leave of ways) {
    await photo.setInputFiles(PHOTO);
    await expect(dialog.getByRole("group", { name: /^Position of the picture/ })).toBeFocused();
    await leave();
    await expect(photo).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Use it" })).toHaveCount(0);
  }
  // Also once someone thought better of closing everything.
  await photo.setInputFiles(PHOTO);
  await dialog.getByRole("button", { name: "Close" }).click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await page.goBack();
  await expect(photo).toBeFocused();
  await expect(question).toHaveCount(0);
  await expect(dialog.getByLabel(/^Bio/)).toHaveValue("Half a sentence");

  await page.goBack();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/oskarnowak$/);
});

test("the part of a photo that was in the frame is the part that is kept", async ({
  page,
  context,
}) => {
  await signIn(context, "oskarnowak");
  await open(page, "/oskarnowak");
  // Every quarter of it has a colour of its own.
  const quarters = ["red", "lime", "blue", "white"];
  const photo = await page.evaluate((colors) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 800;
    const context2d = canvas.getContext("2d")!;
    for (const [index, color] of colors.entries()) {
      context2d.fillStyle = color;
      context2d.fillRect((index % 2) * 400, Math.floor(index / 2) * 400, 400, 400);
    }
    return canvas.toDataURL("image/png").replace(/^.*,/, "");
  }, quarters);
  await page.getByRole("button", { name: "Edit profile" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit profile" });
  await dialog.getByLabel("Change photo").setInputFiles({
    name: "four.png",
    mimeType: "image/png",
    buffer: Buffer.from(photo, "base64"),
  });
  const stage = dialog.getByRole("group", { name: /^Position of the picture/ });
  await expect(stage).toBeFocused();
  await dialog.getByRole("slider").fill("0.5");

  // The point where they meet goes a quarter of the frame to the right, and as much up.
  // It has slid in once a mouse can be over it.
  await stage.hover();
  const frame = (await stage.locator("> div").boundingBox())!;
  const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  await page.mouse.down();
  await page.mouse.move(x + frame.width / 4, y - frame.height / 4);
  await page.mouse.up();
  await dialog.getByRole("button", { name: "Use it" }).click();

  const kept = dialog.locator("img[src^=blob]");
  await expect(kept).toHaveCount(1);
  const around = await kept.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = new OffscreenCanvas(100, 100);
    const context2d = canvas.getContext("2d")!;
    context2d.drawImage(image, 0, 0, 100, 100);
    return [20, 30].flatMap((top) =>
      [70, 80].map((left) => {
        const [red = 0, green = 0, blue = 0] = context2d.getImageData(left, top, 1, 1).data;
        if (red > 127) return blue > 127 ? "white" : "red";
        return green > 127 ? "lime" : blue > 127 && "blue";
      }),
    );
  });
  expect(around).toEqual(quarters);
});

test("a block hides both from each other until it ends", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await signIn(context, "oskarnowak");
  await open(page, "/joelpratt");
  await page.getByRole("button", { name: "More about Joel Pratt" }).click();
  await page.getByRole("menuitem", { name: "Block @joelpratt" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Block" }).click();
  await expect(page.getByText("You blocked Joel Pratt")).toBeVisible();
  await expect(postsOf(page)).toHaveCount(0);

  const other = await browser.newContext({ baseURL });
  await signIn(other, "joelpratt");
  const theirs = await other.newPage();
  await open(theirs, "/oskarnowak");
  await expect(theirs.getByText("Oskar Nowak blocked you")).toBeVisible();
  await expect(postsOf(theirs)).toHaveCount(0);
  await other.close();

  await open(page, "/settings/blocked");
  await page.getByRole("button", { name: "Unblock Joel Pratt" }).click();
  await expect(page.getByRole("button", { name: "Block Joel Pratt" })).toBeVisible();
  await open(page, "/joelpratt");
  await expect(postsOf(page).first()).toBeVisible();
});

test("a pinned list is a tab on Home, in the order you give it", async ({ page, context }) => {
  await signIn(context, "remy");
  await open(page, "/lists");
  const name = `Bakers ${Date.now() % 1000}`;
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByRole("dialog").getByLabel(/^Name/).fill(name);
  await page.getByRole("button", { name: "Create list" }).click();
  await page.getByRole("button", { name: "Add people" }).click();
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  const field = page.getByRole("searchbox", { name: "Add people" });
  const typed = "laylaman";
  await field.pressSequentially(typed, { delay: 50 });
  await page.getByRole("button", { name: /^Add / }).first().click();
  await expect(page.getByRole("button", { name: /^Added\. Remove / }).first()).toBeVisible();
  // Not about every letter, though a slow machine leaves a pause between some.
  expect(asked.filter((url) => url.includes("/search/people")).length).toBeLessThan(typed.length);

  await open(page, "/lists");
  await page.getByRole("button", { name: `Pin ${name}` }).click();
  const grip = page.getByRole("button", { name: `Move ${name}. Use the arrow keys` });
  // It is the last one until it is moved up, past however many there are.
  const saved = page.waitForResponse("**/api/v1/pinned-lists");
  await grip.press("ArrowUp");
  await expect(grip).toBeFocused();
  await saved;
  await open(page, "/");
  const tabs = () => page.getByRole("main").getByRole("tab").allTextContents();
  expect((await tabs()).at(-2)).toBe(name);

  await open(page, "/lists");
  await grip.hover();
  await page.mouse.down();
  await page.mouse.move(600, 0, { steps: 10 });
  const pulled = page.waitForResponse("**/api/v1/pinned-lists");
  await page.mouse.up();
  await pulled;
  await open(page, "/");
  expect((await tabs()).slice(0, 3)).toEqual(["For you", "Following", name]);
  await page.getByRole("tab", { name }).click();
  await expect(postsOf(page).first().getByText("ليلى منصور").first()).toBeVisible();

  await open(page, "/lists");
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Delete list" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});

test("when the rest of a list doesn’t come, it isn’t asked for over and over", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  await open(page, "/lists");
  let asked = 0;
  await page.route("**/lists/*/people/members*", (route) => {
    if (!route.request().url().includes("cursor"))
      return route.fulfill({ json: { items: [], next: "more" } });
    asked++;
    return route.fulfill({ status: 429, json: { message: "Not so fast" } });
  });
  const main = page.getByRole("main");
  await main
    .getByRole("link", { name: /Allotment people/ })
    .first()
    .click();
  await main.getByRole("link", { name: /^\d+ (person|people)$/ }).click();
  await page.getByRole("searchbox", { name: "Add people" }).fill("marta");
  await expect(main.getByRole("button", { name: "Add Marta Ruiz" })).toBeVisible();
  expect(asked).toBe(1);
});

test("a reply waits behind a button while the notifications are open, and then has a mark", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await signIn(context, "remy");
  await open(page, "/remy");
  const post = await postsOf(page).first().getAttribute("data-post");
  await open(page, "/notifications");

  const other = await browser.newContext({ baseURL });
  await signIn(other, "oskarnowak");
  const theirs = await other.newPage();
  const words = `hello from the tests ${Date.now()}`;
  await open(theirs, `/remy/post/${post}`);
  await theirs.getByRole("textbox", { name: "Your reply" }).fill(words);
  await theirs.keyboard.press("Control+Enter");

  const show = page.locator("[data-show-new]");
  await expect(show).toHaveText("1 new");
  const first = page.getByRole("main").getByRole("article").first();
  await expect(first).not.toContainText(words);
  await show.click();
  await expect(first).toContainText(words);
  const mark = first.getByRole("img", { name: "New" });
  await expect(mark).toBeVisible();
  // It goes once it has been looked at.
  await expect(mark).toHaveCount(0);

  // Elsewhere it is a number on the tab.
  await open(page, "/settings");
  await theirs
    .getByRole("article", { name: words })
    .getByRole("button", { name: /^Like/ })
    .waitFor();
  await theirs.getByRole("textbox", { name: "Your reply" }).fill(`${words} again`);
  await theirs.keyboard.press("Control+Enter");
  await expect(page).toHaveTitle(/^\(\d+\) Settings/);
  await other.close();
});

test("another tab of a profile starts at its top, and coming back finds the old place", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  await open(page, "/kofimensah");
  const tabs = page.getByRole("tablist");
  await postsOf(page).nth(7).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Kofi Mensah. Back to the top" })).toBeVisible();
  await page.getByRole("tab", { name: "Replies" }).click();
  // Right under the tabs, which stay where they are.
  await expect
    .poll(async () => (await postsOf(page).first().boundingBox())?.y)
    .toBeCloseTo((await tabs.boundingBox())!.y + 52, -1);

  const reply = postsOf(page).nth(3);
  await reply.scrollIntoViewIfNeeded();
  const id = await reply.getAttribute("data-post");
  const same = page.locator(`article[data-post="${id}"]`);
  const { y } = (await same.boundingBox())!;
  await same.locator("p[dir]").last().click();
  await expect(page).toHaveURL(new RegExp(`/post/${id}$`));
  await page.goBack();
  await expect.poll(async () => (await same.boundingBox())?.y).toBeCloseTo(y, -1);
});

test("the field at the side opens search with a press or Enter, not by passing it", async ({
  page,
  context,
}) => {
  await signIn(context, "remy");
  await open(page, "/about");
  const side = page.getByRole("complementary").getByRole("link", { name: "Search" });
  const field = page.getByRole("main").getByLabel("Search");
  await page.getByRole("link", { name: "Licences" }).focus();
  await page.keyboard.press("Tab");
  await expect(side).toBeFocused();
  await expect(page).toHaveURL(/\/about$/);
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await page.goBack();
  await side.hover();
  await page.mouse.down();
  await expect(field).toBeFocused();
  await page.mouse.up();
  await expect(field).toBeFocused();
});

test("search suggests while you type, and marks what it found", async ({ page, context }) => {
  await signIn(context, "remy");
  await open(page, "/");
  await page.keyboard.press("/");
  await expect(page).toHaveURL(/\/search$/);
  const field = page.getByRole("main").getByLabel("Search");
  await expect(field).toBeFocused();
  await page.keyboard.type("kofi");
  await expect(page.getByRole("option", { name: /Kofi Mensah/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/kofimensah$/);

  await page.goBack();
  await field.fill("bread");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=bread$/);
  await expect(page.locator("mark").first()).toHaveText(/bread/i);

  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "bread", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=bread$/);
});
