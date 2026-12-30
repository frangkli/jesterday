import { type BrowserContext, expect, type Page } from "@playwright/test";

/** Signs in as someone from the sample data. */
export async function signIn(context: BrowserContext, handle: string) {
  const answer = await context.request.post("/api/local", { data: { action: "sign-in", handle } });
  expect(answer.ok()).toBe(true);
}

/** Collects everything a page complains about, such as a difference from what the server wrote. */
export function complaintsOf(page: Page) {
  const complaints: string[] = [];
  page.on("pageerror", (error) => complaints.push(String(error)));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) complaints.push(message.text());
  });
  return complaints;
}

/** Opens a page and waits until it answers to clicks, menus and dialogs included. */
export async function open(page: Page, address: string) {
  await page.goto(address);
  await untilAlive(page);
  // Only once what it opens is there does a button say that it is closed.
  await expect(page.locator("[aria-haspopup]:not([aria-expanded])")).toHaveCount(0);
}

/** Until everything has come that a page needs to work. Nothing opens on the welcome page. */
export async function untilAlive(page: Page) {
  await page.waitForFunction(() => window.isAlive);
  const isWelcome = page.getByRole("link", { name: "Join or sign in" });
  await expect(page.getByRole("region", { name: "Notifications" }).or(isWelcome)).toBeAttached();
}

/** Asks until the answer is twice the same. A page that has just come still draws and puts away. */
export async function steady<Answer>(ask: () => Promise<Answer>) {
  const answers: Answer[] = [];
  await expect
    .poll(
      async () => {
        answers.push(await ask());
        return answers.length > 1 && answers.at(-1) === answers.at(-2);
      },
      { intervals: [200] },
    )
    .toBe(true);
  return answers.at(-1)!;
}

export const postsOf = (page: Page) => page.getByRole("main").locator("article[data-post]");
