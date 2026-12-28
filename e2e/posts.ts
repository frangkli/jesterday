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

/** Makes today the day of these posts and waits until they are out. Nobody can do that on the site. */
export async function makeDue(...ids: string[]) {
  const db = new pg.Client(process.env.DATABASE_URL);
  await db.connect();
  await db.query("UPDATE posts SET due_at = now() WHERE id = ANY($1)", [ids]);
  await expect
    .poll(async () => {
      const { rows } = await db.query(
        "SELECT count(published_at)::int AS out FROM posts WHERE id = ANY($1)",
        [ids],
      );
      return rows[0].out;
    })
    .toBe(ids.length);
  await db.end();
}

/** Posts something that goes out now. */
export async function goOut(context: BrowserContext, text: string, more: object = {}) {
  const id = newId();
  const dueAt = new Date(Date.now() + 8 * 86_400_000).toISOString();
  await send(context.request, "POST", "/posts", { id, parts: [{ text }], dueAt, ...more });
  await makeDue(id);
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
