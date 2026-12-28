import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";

import { startClerk, tokenFor } from "../../test/clerk.ts";
import { RIGHT_CODE, standInForClerk } from "../clerk.ts";
import { complaintsOf } from "../people.ts";

const PHOTO = path.join(import.meta.dirname, "../../sample/photos/door.webp");
const run = promisify(execFile);
let compose: (...args: string[]) => Promise<string>;
let clerk: Awaited<ReturnType<typeof startClerk>>;

test.beforeAll(async ({ baseURL }) => {
  const { origin, port } = new URL(baseURL!);
  clerk = await startClerk("0.0.0.0");
  const env = {
    ...process.env,
    ...clerk.env,
    DOMAIN: "localhost",
    DATABASE_PASSWORD: "onlyfortests",
    ORIGIN: origin,
    PORT: port,
    CLERK_PORT: new URL(clerk.env.CLERK_API_URL).port,
  };
  const files = ["-f", "deploy/compose.yaml", "-f", "e2e/deploy/compose.yaml"];
  const project = ["compose", "-p", "jesterday-test", "--env-file", "/dev/null", ...files];
  compose = async (...args) => (await run("docker", [...project, ...args], { env })).stdout;
  await compose("up", "--detach", "--build", "--wait");
});

test.afterAll(async () => {
  if (test.info().status !== test.info().expectedStatus) console.log(await compose("logs"));
  await compose("down", "--volumes");
  clerk.close();
});

const sql = (query: string) =>
  compose("exec", "-T", "postgres", "psql", "-U", "postgres", "-Atc", query, "app");
const script = (...args: string[]) => compose("exec", "-T", "web", "node", ...args);

test("someone signs in and posts a photo, which outlives the server until it is taken down", async ({
  page,
  context,
  baseURL,
}) => {
  const ORIGIN = baseURL!;
  const complaints = complaintsOf(page);
  const accounts = await standInForClerk(context, ORIGIN);
  await page.goto("/sign-in");
  await page.getByRole("textbox", { name: "Email address" }).fill("ann@example.com");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByRole("textbox", { name: "The code from the email" }).fill(RIGHT_CODE);
  await page.getByRole("textbox", { name: "Handle" }).fill("ann");
  await expect(page.getByText("Nobody has it yet.")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Skip" }).click();
  // Nobody is here yet whom they could follow.
  await page.goto("/");

  await page.getByRole("textbox", { name: "Write a post" }).click();
  await page.keyboard.type("Seen on the way");
  await page.locator("[data-composer=inline] input[type=file]").setInputFiles(PHOTO);
  await expect(page.getByRole("button", { name: /^Photo\./ })).toBeVisible();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await page.getByRole("button", { name: "View" }).click();
  await expect(page).toHaveURL("/scheduled");
  // Nobody can do this on the site. It goes out by itself, and the page hears of it.
  await sql("UPDATE posts SET due_at = now()");
  await page.goto("/ann");
  const post = page.getByRole("main").getByRole("article", { name: "Seen on the way" });
  const photo = post.getByRole("img").last();
  const isShown = () => photo.evaluate((image: HTMLImageElement) => image.naturalWidth > 0);
  await expect.poll(async () => (await post.count()) > 0 && isShown()).toBe(true);
  const id = await post.getAttribute("data-post");

  // Like an upgrade: every container is a new one, and only the volumes are the same.
  await compose("up", "--detach", "--force-recreate", "--wait");
  await page.reload();
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();
  await expect.poll(isShown).toBe(true);
  expect(complaints).toEqual([]);

  const bob = { authorization: `Bearer ${tokenFor("user_bob", { azp: ORIGIN })}` };
  for (const [address, data] of [
    ["me/setup", { handle: "bob", name: "Bob" }],
    [`posts/${id}/report`, { reason: "spam" }],
  ] as const)
    expect((await context.request.post(`/api/v1/${address}`, { headers: bob, data })).ok()).toBe(
      true,
    );
  const address = `${ORIGIN}/ann/post/${id}`;
  expect(await script("scripts/moderate.mjs", "reports")).toContain(address);
  await script("scripts/moderate.mjs", "remove-post", address);
  await expect(post).toHaveCount(0); // While the page is open.
  await script("scripts/moderate.mjs", "remove-person", "@ann", "--sure");
  expect(clerk.state.deleted).toEqual([accounts.state.account]);
  expect((await context.request.get("/ann")).status()).toBe(404);

  await compose("stop", "web");
  expect(await compose("ps", "--all", "--format", "{{.Service}} {{.ExitCode}}")).toContain("web 0");
});
