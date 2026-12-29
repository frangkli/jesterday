import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";

import { CLERK_KEYS, tokenFor } from "../../test/clerk.ts";
import { RIGHT_CODE, standInForClerk } from "../clerk.ts";
import { complaintsOf, postsOf } from "../people.ts";

const PHOTO = path.join(import.meta.dirname, "../../sample/photos/door.webp");
const TERMS = "https://our.example.org/terms";
const run = promisify(execFile);
let env: NodeJS.ProcessEnv;
let folder: string;
let settings: string;

/** The example, filled in as someone would, and two settings that only a test needs. */
async function fillIn(origin: string) {
  const values = {
    APP_URL: origin,
    DATABASE_PASSWORD: "p@ss/w#rd $x %41", // Signs that mean something in an address or to Docker.
    TERMS_URL: TERMS,
    ...CLERK_KEYS,
  };
  let text = await readFile("deploy/.env.example", "utf8");
  for (const [name, value] of Object.entries(values)) {
    expect(text).toMatch(new RegExp(`^${name}=`, "m"));
    text = text.replace(
      new RegExp(`^${name}=(["']?).*$`, "m"),
      (_line, quote: string) => `${name}=${quote}${value.trim()}${quote}`,
    );
  }
  return `${text}
CLERK_API_URL=http://clerk:8080
PUBLISH_EVERY_MS=100
`;
}

/** The one command there is. */
async function up() {
  const { stdout } = await run("deploy/up.sh", { env });
  // Chromium drops what it loads whenever this machine gets a network, and Docker's take up to 2 s.
  await setTimeout(3000);
  return stdout;
}
/** A line of docs/deploy.md, in the folder with the settings. */
const shell = (line: string) => run("sh", ["-c", line], { env, cwd: folder });
const compose = async (...args: string[]) =>
  (await run("docker", ["compose", ...args], { env })).stdout;

test.beforeAll(async ({ baseURL }) => {
  const { origin, port } = new URL(baseURL!);
  folder = await mkdtemp(path.join(tmpdir(), "settings-"));
  settings = path.join(folder, ".env");
  await writeFile(settings, await fillIn(origin));
  const files = ["deploy/compose.yaml", "e2e/deploy/compose.yaml"];
  const name = process.env.COMPOSE_PROJECT_NAME ?? "jesterday-test";
  env = {
    ...process.env,
    COMPOSE_PROJECT_NAME: name,
    IMAGE: name,
    COMPOSE_FILE: files.map((file) => path.resolve(file)).join(path.delimiter),
    COMPOSE_ENV_FILES: settings,
    SETTINGS: settings,
    PORT: port,
  };
  await up();
});

test.afterAll(async () => {
  if (test.info().status !== test.info().expectedStatus) console.log(await compose("logs"));
  await compose("down", "--volumes");
  await rm(folder, { recursive: true });
});

const sql = (query: string) =>
  compose("exec", "-T", "postgres", "psql", "-U", "postgres", "-Atc", query, "app");
const script = (...args: string[]) => compose("exec", "-T", "web", "node", ...args);

test("someone signs in and posts a photo, which outlives the server until it is taken down", async ({
  page,
  context,
  baseURL,
}) => {
  const site = baseURL!;
  const complaints = complaintsOf(page);
  const { state } = await standInForClerk(context, site);
  await page.goto("/sign-in");
  await expect(page.getByRole("link", { name: "Terms" })).toHaveAttribute("href", TERMS);
  await expect(page.getByRole("link", { name: "Privacy" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue with X" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Email address" }).fill("ann@example.com");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByRole("textbox", { name: "The code from the email" }).fill(RIGHT_CODE);
  await page.getByRole("textbox", { name: "Handle" }).fill("ann");
  await expect(page.getByText("Nobody has it yet.")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Your name and photo" })).toBeVisible();

  const live = page.waitForResponse("**/api/v1/live");
  await page.goto("/");
  await page.getByRole("textbox", { name: "Write a post" }).click();
  await page.keyboard.type("Seen on the way");
  await page.locator("[data-composer=inline] input[type=file]").setInputFiles(PHOTO);
  await expect(page.getByRole("button", { name: /^Photo\./ })).toBeVisible();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await page.getByRole("button", { name: "View" }).click();
  await expect(page).toHaveURL("/scheduled");
  await live; // The page only asks for it once it has been open for a while.
  // Nobody can do this on the site. The post then goes out by itself, and the open page hears of it.
  await sql("UPDATE posts SET due_at = now()");
  // The words before it are still on their way out, with a button of their own.
  const wentOut = page.getByLabel("Your post just went out");
  await wentOut.getByRole("button", { name: "View" }).last().click();
  await expect(page).toHaveURL(/\/ann\/post\/\w+$/);
  const post = postsOf(page).filter({ hasText: "Seen on the way" });
  const photo = post.locator("img[src^='/media/']");
  const isShown = () => photo.evaluate((image: HTMLImageElement) => image.naturalWidth > 0);
  await expect.poll(isShown).toBe(true);
  // How Clerk says that somebody is new.
  expect(complaints.filter((words) => !/status of 422/.test(words))).toEqual([]);

  const address = page.url();
  await page.goto("about:blank"); // Caddy waits for whoever is connected.
  // The server is lost, and a new one gets what the backup has.
  const backups = path.join(folder, "backup");
  const older = Array.from({ length: 8 }, (_, day) => `2026-01-0${day + 1}_040000`);
  for (const name of older) await mkdir(path.join(backups, name), { recursive: true });
  await run("deploy/backup.sh", [backups], { env });
  const [latest = "", ...others] = (await readdir(backups)).toSorted().toReversed();
  expect(others).toEqual(older.slice(2).toReversed());
  expect((await stat(path.join(backups, latest, "app.dump"))).mode & 0o077).toBe(0);
  const from = `from=backup/${latest}`;
  await compose("down", "--volumes");
  await compose("up", "--wait", "postgres");
  await shell(
    `${from}; docker compose exec -T postgres pg_restore -U postgres -d postgres --clean --if-exists --create < $from/app.dump`,
  );
  await shell(
    `${from}; docker compose run --rm -T --no-deps web tar -C /app/media -x < $from/media.tar`,
  );
  // Every container is a new one after this, and only the volumes are the same.
  await compose("down");
  await up();
  expect(await sql("SELECT DISTINCT tableowner FROM pg_tables WHERE schemaname = 'public'")).toBe(
    "site\n",
  );
  // Whoever has the password still can't do everything.
  expect(await sql("SELECT rolname, rolsuper FROM pg_authid WHERE rolpassword IS NOT NULL")).toBe(
    "site|f\n",
  );
  await page.goto(address);
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();
  await expect.poll(isShown).toBe(true);

  const headers = { authorization: `Bearer ${tokenFor("user_bob", { azp: site })}` };
  const id = await post.getAttribute("data-post");
  for (const [what, data] of [
    ["me/setup", { handle: "bob", name: "Bob" }],
    [`posts/${id}/report`, { reason: "spam" }],
  ] as const) {
    const answer = await context.request.post(`/api/v1/${what}`, { headers, data });
    expect(answer.ok(), await answer.text()).toBe(true);
  }
  expect(await script("scripts/moderate.mjs", "reports")).toContain(address);
  await script("scripts/moderate.mjs", "remove-post", address);
  await expect(post).toHaveCount(0); // While the page is open.
  await script("scripts/moderate.mjs", "remove-person", "@ann", "--sure");
  const atClerk = `http://clerk:8080/v1/users/${state.account}`;
  expect(await script("-e", `fetch("${atClerk}").then((it) => console.log(it.status))`)).toBe(
    "404\n",
  );
  expect((await context.request.get("/ann")).status()).toBe(404);

  await compose("stop", "web");
  expect(await compose("ps", "--all", "--format", "{{.Service}} {{.ExitCode}}")).toContain("web 0");
});

test("a changed address counts from the next start", async ({ page, baseURL }) => {
  const other = baseURL!.replace("localhost", "other.localhost");
  await writeFile(settings, await fillIn(other));
  expect(await up()).toContain(`The site runs at ${other}\n`);
  await page.goto(`${other}/health`);
  await expect(page.getByText("ok")).toBeVisible();
});

test("wrong settings are named before anything starts", async () => {
  const example = path.resolve("deploy/.env.example");
  const empty = {
    ...env,
    COMPOSE_PROJECT_NAME: `${env.COMPOSE_PROJECT_NAME}-empty`,
    COMPOSE_ENV_FILES: example,
    SETTINGS: example,
  };
  try {
    await expect(run("deploy/up.sh", { env: empty })).rejects.toThrow(
      /- DATABASE_PASSWORD is missing.*\n- APP_URL isn’t right.*\n- CLERK_PUBLISHABLE_KEY is/,
    );
    const { stdout } = await run("docker", ["compose", "ps", "--all", "--quiet"], { env: empty });
    expect(stdout).toBe("");
  } finally {
    await run("docker", ["compose", "down", "--volumes"], { env: empty });
  }
});
