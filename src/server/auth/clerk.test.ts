import { createSign, generateKeyPairSync } from "node:crypto";
import { once } from "node:events";
import http from "node:http";

import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";

import { createApi } from "#/shared/client.ts";
import { newId } from "#/shared/id.ts";

import { startServer, stopServers } from "../../../test/server.ts";
import { createWorld, type World } from "../../../test/world.ts";

// The production build with keys of our own, and a small server in place of Clerk's. No network.
const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const PUBLIC_KEY = `pk_live_${Buffer.from("clerk.our.example.org$").toString("base64")}`;
const ORIGIN = "https://our.example.org";

function tokenFor(account: string, more: { azp?: string; exp?: number } = {}) {
  const now = Math.floor(Date.now() / 1000);
  // Clerk marks its session tokens with this category.
  const head = { alg: "RS256", typ: "JWT", kid: "ins_test", cat: "cl_B7d4PD111AAA" };
  const claims = {
    iss: "https://clerk.our.example.org",
    sub: account,
    sid: `sess_${account}`,
    v: 2,
    azp: ORIGIN,
    iat: now - 5,
    nbf: now - 10,
    exp: now + 60,
    sts: "active",
    ...more,
  };
  const body = [head, claims]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  return `${body}.${createSign("RSA-SHA256").update(body).sign(keys.privateKey, "base64url")}`;
}

let isDown = false;
const deleted: string[] = [];
const clerk = http.createServer((request, response) => {
  const answer = (status: number, body: unknown) =>
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  const id = /^\/v1\/users\/(\w+)$/.exec(request.url ?? "")?.[1];
  if (isDown) answer(503, { errors: [] });
  else if (!id || deleted.includes(id)) answer(404, { errors: [{ code: "resource_not_found" }] });
  else if (request.method === "DELETE") {
    deleted.push(id);
    answer(200, { object: "user", id, deleted: true });
  } else
    answer(200, {
      object: "user",
      id,
      username: null,
      first_name: "Ann",
      last_name: "Bee",
      has_image: true,
      image_url: "http://127.0.0.1/ann.png",
      phone_numbers: [],
      web3_wallets: [],
      primary_email_address_id: "e",
      email_addresses: [],
      external_accounts: [
        {
          object: "external_account",
          id: "x",
          provider: "oauth_x",
          username: "ann_on_x",
        },
      ],
    });
});

let world: World;
let url: string;
beforeAll(async () => {
  world = await createWorld();
  clerk.listen(0, "127.0.0.1");
  await once(clerk, "listening");
  const address = clerk.address();
  if (!address || typeof address === "string") throw new Error("no port");
  ({ url } = await startServer({
    DATABASE_URL: world.url,
    LOCAL_TOOLS: "false",
    APP_URL: ORIGIN,
    CLERK_PUBLISHABLE_KEY: PUBLIC_KEY,
    CLERK_SECRET_KEY: "sk_live_test",
    CLERK_JWT_KEY: keys.publicKey,
    CLERK_API_URL: `http://127.0.0.1:${address.port}`,
  }));
});
beforeEach(() => {
  isDown = false;
});
afterAll(async () => {
  stopServers();
  clerk.close();
  await world.end();
});

const apiWith = (token: string | null) =>
  createApi({ origin: url, token: () => Promise.resolve(token) });
let accounts = 0;
/** Someone who just signed in for the first time. */
function newcomer() {
  const account = `user_${++accounts}`;
  return { account, api: apiWith(tokenFor(account)) };
}

test("without a session nobody is signed in", async () => {
  const { account } = newcomer();
  const bad = {
    none: null,
    nonsense: "abc",
    changed: tokenFor(account).replace(/.{4}$/, "AAAA"),
    old: tokenFor(account, { exp: Math.floor(Date.now() / 1000) - 60 }),
    elsewhere: tokenFor(account, { azp: "https://evil.example.org" }),
  };
  for (const [name, token] of Object.entries(bad)) {
    const { person, setup, features } = await apiWith(token).me.get();
    expect({ name, person, setup, signIn: features.signIn, local: features.local }).toEqual({
      name,
      person: null,
      setup: null,
      signIn: true,
      local: false,
    });
    await expect(apiWith(token).scheduled.list()).rejects.toMatchObject({ status: 401 });
  }
  expect((await fetch(`${url}/api/local`)).status).toBe(404);
});

test("the first sign-in suggests a profile, and setting it up makes a user", async () => {
  await world.person("ann_on_x");
  const { account, api } = newcomer();
  const { person, setup } = await api.me.get();
  expect(person).toBeNull();
  expect(setup).toEqual({
    handle: "ann_on_x1",
    name: "Ann Bee",
    avatar: "http://127.0.0.1/ann.png",
  });
  await expect(api.scheduled.list()).rejects.toMatchObject({ status: 401 });

  expect(await api.me.handle({ handle: "ANN_on_x" })).toEqual({ problem: "taken" });
  await expect(api.me.setup({ handle: "ANN_on_x", name: "Ann" })).rejects.toMatchObject({
    code: "HANDLE_TAKEN",
    status: 409,
  });
  await expect(api.me.setup({ handle: "admin", name: "Ann" })).rejects.toMatchObject({
    status: 400,
  });
  const made = await api.me.setup({ handle: "ann", name: " Ann\u202E " });
  expect(made).toMatchObject({ handle: "ann", name: "Ann", avatar: null });
  // The answer got lost, so the app asks again.
  expect(await api.me.setup({ handle: "ann", name: "Ann" })).toEqual(made);
  expect(await api.me.get()).toMatchObject({ person: { id: made.id }, setup: null });

  const live = await api.live();
  expect((await live.next()).value).toEqual({ kind: "resync" });
  await live.return();

  // The website sends cookies instead. The second one says since when this browser is signed in.
  const page = (cookie: string) => fetch(`${url}/api/v1/me`, { headers: { cookie } });
  const known = await page(`__session=${tokenFor(account)}; __client_uat=1`);
  expect(await known.json()).toMatchObject({ person: { id: made.id } });
  const signedOut = await page(`__session=${tokenFor(account)}; __client_uat=0`);
  expect(await signedOut.json()).toMatchObject({ person: null });
});

test("two tabs that finish at once make one user", async () => {
  const { api } = newcomer();
  const both = await Promise.all(
    ["twin_a", "twin_b"].map((handle) => api.me.setup({ handle, name: "Twin" })),
  );
  expect(both[0]!.id).toBe(both[1]!.id);
  const found = await world.db
    .selectFrom("users")
    .select("id")
    .where("name", "=", "Twin")
    .execute();
  expect(found).toHaveLength(1);
});

test("two people who want the same handle at once", async () => {
  const answers = await Promise.allSettled(
    ["Wanted", "wanted"].map((handle) => newcomer().api.me.setup({ handle, name: "W" })),
  );
  expect(answers.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
});

test("deleting an account also deletes it at Clerk, or changes nothing", async () => {
  const { account, api } = newcomer();
  const { id } = await api.me.setup({ handle: "leaving", name: "Leaving" });
  const friend = await world.person("friend");
  await api.people.follow({ id: friend, on: true });

  await expect(api.me.remove({ handle: "friend" })).rejects.toMatchObject({ status: 400 });
  isDown = true;
  await expect(api.me.remove({ handle: "leaving" })).rejects.toMatchObject({ status: 503 });
  expect(await api.me.get()).toMatchObject({ person: { id, following: 1 } });

  isDown = false;
  await api.me.remove({ handle: "@Leaving" });
  expect(deleted).toContain(account);
  // The session outlives its account by up to a minute.
  expect(await api.me.get()).toMatchObject({ person: null, setup: null });
  expect(await world.as(null).people.get({ handle: "friend" })).toMatchObject({ followers: 0 });
});

test("while Clerk is down people stay signed in, and new ones get an empty form", async () => {
  const [{ api }, late] = [newcomer(), newcomer()];
  await api.me.setup({ handle: "early", name: "Early" });
  isDown = true;
  expect(await api.me.get()).toMatchObject({ person: { handle: "early" } });
  expect(await late.api.me.get()).toMatchObject({ setup: { handle: "", name: "", avatar: null } });
});

test("a sample person is nobody where LOCAL_TOOLS is off", async () => {
  const id = await world.person(`sample${newId().slice(0, 6)}`);
  const answer = await fetch(`${url}/api/v1/me`, { headers: { cookie: `sample=${id}` } });
  expect(await answer.json()).toMatchObject({ person: null });
});
