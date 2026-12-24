import { type BrowserContext, expect, type Page, test as base } from "@playwright/test";

import { startClerk, tokenFor } from "../test/clerk.ts";
import { startApp } from "./app.ts";
import { RIGHT_CODE, standInForClerk } from "./clerk.ts";
import { complaintsOf, postsOf } from "./people.ts";

const PORT = Number(process.env.E2E_PORT ?? 3199) + 1;
const ORIGIN = `http://localhost:${PORT}`;

type Clerk = Awaited<ReturnType<typeof standInForClerk>>;
/** Our server with real accounts, and Clerk's own code in the browser. Only Clerk's server is ours. */
const test = base.extend<{ clerk: Clerk }, { server: void }>({
  server: [
    // oxlint-disable-next-line no-empty-pattern -- Playwright wants to see it.
    async ({}, use) => {
      const clerk = await startClerk();
      const app = await startApp(PORT, { ...clerk.env, LOCAL_TOOLS: "false", APP_URL: ORIGIN });
      await use();
      app.kill();
      clerk.close();
    },
    { scope: "worker", auto: true },
  ],
  baseURL: ORIGIN,
  clerk: async ({ context }, use) => use(await standInForClerk(context, ORIGIN)),
});

const heading = (page: Page, name: string) => page.getByRole("heading", { name, level: 1 });

const codeField = (page: Page) => page.getByRole("textbox", { name: "The code from the email" });

async function askForCode(page: Page, email: string) {
  await page.getByRole("textbox", { name: "Email address" }).fill(email);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(heading(page, "Check your email")).toBeVisible();
  await expect(codeField(page)).toBeFocused();
}

/** Someone who was here before, so signing in is all there is to do. Their email is `{handle}@example.com`. */
async function makeProfile(context: BrowserContext, { state }: Clerk, handle: string) {
  const account = `user_${handle}`;
  const answer = await context.request.post("/api/v1/me/setup", {
    headers: { authorization: `Bearer ${tokenFor(account, { azp: ORIGIN })}` },
    data: { handle, name: "Known", avatarId: null },
  });
  expect(answer.ok()).toBe(true);
  state.accounts.set(`${handle}@example.com`, account);
  return account;
}

test("someone new gets in with a code, chooses a handle and is back where they were", async ({
  page,
  clerk,
}) => {
  const complaints = complaintsOf(page);
  await page.goto("/martaruiz");
  await postsOf(page).first().getByRole("button", { name: /^Like/ }).click();
  await expect(page).toHaveURL("/sign-in?next=%2Fmartaruiz");

  await askForCode(page, "ann@example.com");
  await page.keyboard.type("111111");
  await expect(page.getByText("That code isn’t right.")).toBeVisible();
  await expect(codeField(page)).toBeFocused();
  // Clerk remembers where they are.
  await page.reload();
  await expect(heading(page, "Check your email")).toBeVisible();
  await codeField(page).focus();
  await page.keyboard.type(RIGHT_CODE);

  await expect(heading(page, "Choose a handle")).toBeVisible();
  const handle = page.getByRole("textbox", { name: "Handle" });
  await handle.fill("martaruiz");
  await expect(page.getByText("Someone already has that one.")).toBeVisible();
  await handle.fill(`ann${Date.now() % 1e9}`);
  await expect(page.getByText("Nobody has it yet.")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Your name and photo")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Ann Bee");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(heading(page, "Follow a few people")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Skip" }).last().click();
  await expect(page).toHaveURL("/martaruiz");
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();
  expect(clerk.state.codesSent).toBe(1);
  expect(complaints.filter((words) => !/status of 422/.test(words))).toEqual([]);
});

test("someone known is back at the same post, and stays signed in with an old cookie", async ({
  page,
  context,
  clerk,
}) => {
  await makeProfile(context, clerk, "known_one");
  await page.goto("/martaruiz");
  await expect(page.getByRole("region", { name: "Notifications" })).toBeAttached();
  const post = postsOf(page).nth(4);
  await post.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(200);
  const id = await post.getAttribute("data-post");
  const same = page.locator(`article[data-post="${id}"]`);
  const before = await same.boundingBox();
  await same.getByRole("button", { name: /^Like/ }).click();
  await askForCode(page, "known_one@example.com");
  await page.keyboard.type(RIGHT_CODE);
  await expect(page).toHaveURL("/martaruiz");
  await expect.poll(async () => (await same.boundingBox())?.y).toBeCloseTo(before!.y, -1);

  // The tab slept for longer than the cookie is good for.
  await page.waitForFunction(() => window.Clerk?.session);
  const old = tokenFor("user_known_one", { azp: ORIGIN, exp: Math.floor(Date.now() / 1000) - 60 });
  await context.addCookies([{ name: "__session", value: old, url: ORIGIN }]);
  const answer = page.waitForResponse("**/like");
  await same.getByRole("button", { name: /^(Like|Unlike)/ }).click();
  expect((await answer).status()).toBe(200);
});

test("with X: someone new, someone who changes their mind, and someone without an email", async ({
  page,
  clerk,
}) => {
  await page.goto("/sign-in?next=%2Fmartaruiz");
  await page.getByRole("button", { name: "Continue with X" }).click();
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByText(/You didn’t allow it on X/)).toBeVisible();
  await expect(page).toHaveURL("/sign-in?next=%2Fmartaruiz");

  clerk.state.x.email = null;
  await page.getByRole("button", { name: "Continue with X" }).click();
  await page.getByRole("link", { name: "Allow" }).click();
  await expect(heading(page, "Your email address")).toBeVisible();
  await askForCode(page, "ann@example.com");
  await page.keyboard.type(RIGHT_CODE);
  await expect(page).toHaveURL("/start?next=%2Fmartaruiz");
  // What X knows is filled in.
  await expect(page.getByRole("textbox", { name: "Handle" })).toHaveValue(/^ann_on_x/);
});

test("what Clerk refuses is said in our words", async ({ page, clerk }) => {
  await page.goto("/sign-in");
  clerk.refuseNext("sign_ins", "too_many_requests", 429);
  await page.getByRole("textbox", { name: "Email address" }).fill("ann@example.com");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByText(/Wait a minute, then try again/)).toBeVisible();
  await askForCode(page, "ann@example.com");
  clerk.refuseNext("attempt_first_factor", "verification_expired");
  await page.keyboard.type(RIGHT_CODE);
  await expect(page.getByText(/That code has expired/)).toBeVisible();
  clerk.refuseNext("attempt_first_factor", "user_locked", 403, {
    lockout_expires_in_seconds: 1700,
  });
  await page.keyboard.type(RIGHT_CODE);
  await expect(page.getByText(/opens again in 29 minutes/)).toBeVisible();
  await page.getByRole("button", { name: "Use another address" }).click();
  await expect(page.getByRole("button", { name: "Continue with X" })).toBeVisible();
});

test("without Clerk’s code the page says so", async ({ page, clerk }) => {
  clerk.state.isBlocked = true;
  await page.goto("/sign-in");
  await expect(page.getByText(/An ad blocker can be the reason/)).toBeVisible({ timeout: 30_000 });
});

test("signing out reaches every tab", async ({ page, context, clerk }) => {
  await makeProfile(context, clerk, "known_two");
  await page.goto("/sign-in");
  await askForCode(page, "known_two@example.com");
  await page.keyboard.type(RIGHT_CODE);
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/martaruiz");
  await expect(other.getByRole("button", { name: "Your account" })).toBeVisible();

  await page.waitForFunction(() => window.Clerk?.session);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(heading(page, "What you write here goes out in a month.")).toBeVisible();
  await expect(other.getByRole("navigation").getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(other).toHaveURL("/martaruiz");
});
