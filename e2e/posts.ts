import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import pg from "pg";

import { newId } from "#/shared/id.ts";

import { signIn } from "./people.ts";

/** Nobody else says exactly this. */
export const unique = (words: string) => `${words} ${newId()}`;

export async function send(
  request: APIRequestContext,
  method: string,
  path: string,
  data?: object,
) {
  const answer = await request.fetch(`/api/v1${path}`, { method, data });
  expect(answer.ok(), `${path}: ${await answer.text()}`).toBe(true);
}

/** Posts something and lets it go out now, which nobody can do on the site. */
export async function goOut(context: BrowserContext, text: string, more: object = {}) {
  const id = newId();
  const dueAt = new Date(Date.now() + 8 * 86_400_000).toISOString();
  await send(context.request, "POST", "/posts", { id, parts: [{ text }], dueAt, ...more });
  const db = new pg.Client(process.env.DATABASE_URL);
  await db.connect();
  await db.query("UPDATE posts SET due_at = now() WHERE id = $1", [id]);
  await expect
    .poll(async () => {
      const { rows } = await db.query("SELECT published_at FROM posts WHERE id = $1", [id]);
      return rows[0].published_at;
    })
    .not.toBeNull();
  await db.end();
  return id;
}

/** Someone else, with cookies of their own. */
export async function as(context: BrowserContext, handle: string) {
  const other = await context.browser()!.newContext({ baseURL: test.info().project.use.baseURL });
  await signIn(other, handle);
  return other;
}

export const rowOf = (page: Page, id: string) =>
  page.locator(`article[data-row][data-post="${id}"]`);
export const choose = async (
  page: Page,
  id: string,
  button: string | RegExp,
  item: string | RegExp,
) => {
  await rowOf(page, id).getByRole("button", { name: button }).first().click();
  await page.getByRole("menuitem", { name: item }).click();
};
