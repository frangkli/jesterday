import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";

import { env } from "#/server/env.ts";

import { check } from "../scripts/check.ts";
import { CLERK_HOST, startClerk } from "./clerk.ts";
import { createDatabase } from "./database.ts";
import { startServer, stopServers } from "./server.ts";

const SITE = "https://our.example.org";
/** What Clerk's address answers, as far as we look at it. */
const email = { required: true, first_factors: ["email_code"], verifications: ["email_code"] };
const off = { required: false, first_factors: [], verifications: [] };
const GOOD = {
  attributes: { email_address: email, password: off, username: off },
  social: {},
};

let database: Awaited<ReturnType<typeof createDatabase>>;
let files: string;
let clerk: Awaited<ReturnType<typeof startClerk>>;
let url: string;
let settings: object;
beforeAll(async () => {
  database = await createDatabase();
  clerk = await startClerk();
  files = await mkdtemp(path.join(tmpdir(), "media-"));
  const ours = {
    DATABASE_URL: database.url,
    LOCAL_TOOLS: "",
    APP_URL: SITE,
    MEDIA_DIR: files,
    ...clerk.env,
  };
  Object.assign(process.env, ours);
  ({ url } = await startServer(ours));
});
afterAll(async () => {
  stopServers();
  clerk.close();
  await database.drop();
  await rm(files, { recursive: true });
});
beforeEach(() => {
  settings = GOOD;
  env().SIGN_IN_WITH_X = false;
});

/** The internet, with our server at the address of the site and settings of our own at Clerk's. */
const ask = vi.fn<typeof fetch>(async (input, init) => {
  const { origin, pathname, search } = new URL(input instanceof Request ? input.url : input);
  if (origin === SITE) return fetch(`${url}${pathname}${search}`, init);
  if (origin === `https://${CLERK_HOST}`) return Response.json({ user_settings: settings });
  return Response.json({ data: [{ frontend_api_url: `https://${CLERK_HOST}` }] });
});
const run = async () => (await check(ask)).flatMap(({ problems }) => problems);

test("has nothing to say when everything fits together", async () => {
  expect(await run()).toEqual([]);
  // It cleans up after itself.
  expect(await readdir(files)).toEqual([]);
});

test("says what to change at Clerk", async () => {
  settings = {
    attributes: {
      ...GOOD.attributes,
      email_address: off,
      phone_number: { ...off, required: true },
    },
    social: { oauth_x: { enabled: true } },
  };
  expect(await run()).toEqual([
    "Turn on “Verify at sign-up”, with an “Email verification code”.",
    "Turn on “Sign-in with email”, with an “Email verification code”.",
    "Clerk wants a phone number, which our page doesn’t ask for. Turn it off.",
    "X is set up at Clerk, but there is no button for it. Set SIGN_IN_WITH_X to true.",
  ]);
  env().SIGN_IN_WITH_X = true;
  expect(await run()).not.toContainEqual(expect.stringContaining("X"));
  settings = GOOD;
  expect(await run()).toEqual([
    "“Continue with X” leads nowhere. Add X at Clerk, or set SIGN_IN_WITH_X to false.",
  ]);
});

test("tells a wrong key from one of another application", async () => {
  const answers = [
    [Response.json({ errors: [] }, { status: 401 }), /doesn’t know CLERK_SECRET_KEY/],
    [Response.json({ data: [{ frontend_api_url: "https://clerk.other.org" }] }), /belong to diff/],
  ] as const;
  for (const [answer, words] of answers) {
    ask.mockImplementationOnce(() => fetch(`${url}/health`)).mockResolvedValueOnce(answer);
    expect(await run()).toEqual([expect.stringMatching(words)]);
  }
});

test("says why nothing answers, and what that usually means", async () => {
  // How Node says it when a name has several addresses.
  const cause = new AggregateError([new Error("connect ECONNREFUSED 192.0.2.1:443")]);
  ask.mockRejectedValueOnce(new TypeError("fetch failed", { cause }));
  ask.mockResolvedValueOnce(Response.json({ errors: [{ message: "Down" }] }, { status: 500 }));
  expect(await run()).toEqual([
    "connect ECONNREFUSED 192.0.2.1:443. Does the domain point here, and are ports 80 and 443 open?",
    "It gave an answer that we don’t know. Can this server reach the internet?",
  ]);
});
