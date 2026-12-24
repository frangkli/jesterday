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
  // The toaster is the last thing to arrive.
  await expect(page.getByRole("region", { name: "Notifications" })).toBeAttached();
}

export const postsOf = (page: Page) => page.getByRole("main").locator("article[data-post]");
