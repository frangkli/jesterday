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
    if (message.type() === "error" || message.type() === "warning") complaints.push(message.text());
  });
  return complaints;
}

/** The posts someone can see right now, from the top. */
export const postsOf = (page: Page) => page.locator("main article[data-post]");

/** Waits until React has taken over, so a click is not lost. */
export const isAlive = (page: Page) =>
  expect(
    page.locator("[data-toast-viewport], [aria-label=Notifications][role=region]"),
  ).toHaveCount(1);
