import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";

import { createApi } from "#/shared/client.ts";
import { newId } from "#/shared/id.ts";

import { startClerk, tokenFor } from "../../../test/clerk.ts";
import { startServer, stopServers } from "../../../test/server.ts";
import { createWorld, type World } from "../../../test/world.ts";

const ORIGIN = "https://our.example.org";
const tokenOf = (account: string, more: { azp?: string; exp?: number } = {}) =>
  tokenFor(account, { azp: ORIGIN, ...more });

let world: World;
let url: string;
let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => {
  world = await createWorld();
  clerk = await startClerk();
  ({ url } = await startServer({
    DATABASE_URL: world.url,
    LOCAL_TOOLS: "false",
    APP_URL: ORIGIN,
    ...clerk.env,
  }));
});
beforeEach(() => {
  clerk.state.isDown = false;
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
  return { account, api: apiWith(tokenOf(account)) };
}

test("without a session nobody is signed in", async () => {
  const { account } = newcomer();
  const bad = {
    none: null,
    nonsense: "abc",
    changed: tokenOf(account).replace(/.{4}$/, "AAAA"),
    old: tokenOf(account, { exp: Math.floor(Date.now() / 1000) - 60 }),
    elsewhere: tokenOf(account, { azp: "https://evil.example.org" }),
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
  const known = await page(`__session=${tokenOf(account)}; __client_uat=1`);
  expect(await known.json()).toMatchObject({ person: { id: made.id } });
  const signedOut = await page(`__session=${tokenOf(account)}; __client_uat=0`);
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
  clerk.state.isDown = true;
  await expect(api.me.remove({ handle: "leaving" })).rejects.toMatchObject({ status: 503 });
  expect(await api.me.get()).toMatchObject({ person: { id, following: 1 } });

  clerk.state.isDown = false;
  await api.me.remove({ handle: "@Leaving" });
  expect(clerk.state.deleted).toContain(account);
  // The session outlives its account by up to a minute.
  expect(await api.me.get()).toMatchObject({ person: null, setup: null });
  expect(await world.as(null).people.get({ handle: "friend" })).toMatchObject({ followers: 0 });
});

test("while Clerk is down people stay signed in, and new ones get an empty form", async () => {
  const [{ api }, late] = [newcomer(), newcomer()];
  await api.me.setup({ handle: "early", name: "Early" });
  clerk.state.isDown = true;
  expect(await api.me.get()).toMatchObject({ person: { handle: "early" } });
  expect(await late.api.me.get()).toMatchObject({ setup: { handle: "", name: "", avatar: null } });
});

test("a sample person is nobody where LOCAL_TOOLS is off", async () => {
  const id = await world.person(`sample${newId().slice(0, 6)}`);
  const answer = await fetch(`${url}/api/v1/me`, { headers: { cookie: `sample=${id}` } });
  expect(await answer.json()).toMatchObject({ person: null });
});
