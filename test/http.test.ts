import { readFile } from "node:fs/promises";

import { createORPCClient } from "@orpc/client";
import { OpenAPILink } from "@orpc/openapi-client/fetch";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import type { Api } from "#/shared/client.ts";
import { contract } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { seed } from "../scripts/seed.ts";
import { startClerk } from "./clerk.ts";
import { allRoutes, call, goodInputs } from "./routes.ts";
import { startServer, stopServers } from "./server.ts";
import { createWorld, type World } from "./world.ts";

// The production build on the sample data, as a browser uses it: over HTTP, with a cookie.
const ME = "remy";
let world: World;
let url: string;
beforeAll(async () => {
  world = await createWorld();
  await seed(world.db);
  const APP_URL = "https://our.example.org";
  ({ url } = await startServer({ DATABASE_URL: world.url, LOCAL_TOOLS: "true", APP_URL }));
}, 60_000);
afterAll(async () => {
  stopServers();
  await world.end();
});

const post = (address: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(address, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** Signs in and returns the cookie that a browser would keep. */
async function signIn(handle: string) {
  const response = await post(`${url}/api/local`, { action: "sign-in", handle });
  return response.headers.get("set-cookie")!.split(";")[0]!;
}
const apiWith = (cookie: string): Api =>
  createORPCClient(new OpenAPILink(contract, { url: `${url}/api/v1`, headers: { cookie } }));

const photo = new Uint8Array(await readFile("sample/photos/birds.webp"));
async function upload(api: Api) {
  const { media, put } = await api.media.start({
    kind: "image",
    type: "image/webp",
    bytes: photo.length,
    width: 1200,
    height: 800,
  });
  const headers = { "content-type": "image/webp" };
  const sent = await fetch(new URL(put, url), { method: "PUT", headers, body: photo });
  expect(sent.status).toBe(204);
  return media;
}

test("every route works", { timeout: 60_000 }, async () => {
  const api = apiWith(await signIn(ME));
  const live = await api.live();
  expect(await live.next()).toEqual({ done: false, value: { kind: "resync" } });
  const { rows } = await api.feeds.list({ name: "for-you" });
  const theirs = rows.flatMap((row) =>
    row.kind === "post" && row.post.author.handle !== ME ? row.post : [],
  );
  const { id: poll } = await world.db
    .selectFrom("posts")
    .innerJoin("users", "users.id", "authorId")
    .select("posts.id")
    .where("pollClosesAt", ">", new Date())
    .where("handle", "<>", ME)
    .executeTakeFirstOrThrow();
  const mine = await api.people.feed({ handle: ME, tab: "posts" });
  const own = mine.rows.find((row) => row.kind === "post")!;
  const theirAnswer = await world.db
    .selectFrom("posts")
    .innerJoin("posts as root", "root.id", "posts.rootId")
    .innerJoin("users", "users.id", "root.authorId")
    .select("posts.id")
    .where("handle", "=", ME)
    .whereRef("posts.authorId", "<>", "root.authorId")
    .where("posts.deletedAt", "is", null)
    .executeTakeFirstOrThrow();
  const list = newId();
  await api.lists.create({ id: list, name: "Birds", description: "", private: true });
  const uploads = await Promise.all(Array.from({ length: 4 }, () => upload(api)));
  const inputs = goodInputs({
    person: theirs[0]!.author,
    post: theirs[0]!.id,
    poll,
    me: {
      handle: ME,
      post: own.post.id,
      answer: theirAnswer.id,
      list,
      draft: (await api.drafts.list())[0]!.id,
    },
    uploads: uploads.map(({ id }) => id),
  });
  expect(Object.keys(inputs)).toHaveLength(allRoutes().size - 1);

  const answers: Record<string, unknown> = {};
  for (const [route, input] of Object.entries(inputs))
    answers[route] = await call(api, route, input).catch((error: unknown) => String(error));
  const failed = Object.entries(answers).filter(([, answer]) => typeof answer === "string");
  // Sample people have a profile without a sign-in, so there is nothing to set up.
  expect(failed).toEqual([["me.setup", "Error: Sign in first."]]);
  expect(answers["posts.reply"]).toMatchObject({
    parts: [{ text: "Hi", media: [{ alt: "A cat" }] }],
  });
  expect(answers["lists.people"]).toMatchObject({ items: [] });
  // Everything of that person went with them, also the file of a post.
  expect((await fetch(new URL(uploads[2]!.url, url))).status).toBe(404);
  await world.expectRightCounts();
  await live.return?.();
});

test("a request that is too big or makes no sense is refused", async () => {
  const cookie = await signIn("samwhitlock");
  const put = (body: string | ReadableStream) => {
    const init = { body, duplex: "half", headers: { "content-type": "application/json", cookie } };
    return fetch(`${url}/api/v1/me/muted-words`, { ...init, method: "PUT" });
  };
  const huge = JSON.stringify({ word: "x".repeat(2_100_000), on: true });
  expect((await put(huge)).status).toBe(413);
  // Without saying how big it is.
  expect((await put(new Blob([huge]).stream())).status).toBe(413);
  expect((await put("{")).status).toBe(400);
  expect((await put("[]")).status).toBe(400);
  expect((await put('{"word":"spoiler","on":true}')).status).toBe(200);
  expect((await fetch(`${url}/api/v1/nothing`)).status).toBe(404);
});

test("nothing changes because the page of another site asks", async () => {
  const cookie = await signIn("samwhitlock");
  const setWord = (headers: Record<string, string>) =>
    fetch(`${url}/api/v1/me/muted-words`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie, ...headers },
      body: JSON.stringify({ word: "spoiler", on: true }),
    });
  for (const [name, value] of [
    ["sec-fetch-site", "cross-site"],
    ["sec-fetch-site", "same-site"],
    ["origin", "https://example.org"],
  ] as const)
    expect((await setWord({ [name]: value })).status).toBe(403);
  expect((await setWord({ "sec-fetch-site": "same-origin" })).status).toBe(200);
  expect((await setWord({ origin: url })).status).toBe(200);
});

test("a page is small on the way, and kept by nobody once someone is signed in", async () => {
  const cookie = await signIn("samwhitlock");
  const page = await fetch(url, { headers: { cookie, "accept-encoding": "gzip" } });
  expect(page.headers.get("content-encoding")).toBe("gzip");
  expect(await page.text()).toContain("New post");
  expect(page.headers.get("cache-control")).toBe("private, no-store");
  expect(page.headers.get("x-content-type-options")).toBe("nosniff");
  expect(page.headers.get("content-security-policy")).toMatch(
    /^script-src 'nonce-[-\w]{36}' 'strict-dynamic';.* frame-ancestors 'none'$/,
  );
});

test("only photos, videos and what everyone gets alike may be kept on the way", async () => {
  const cookie = await signIn("samwhitlock");
  const { avatar } = (await apiWith(cookie).me.get()).person!;
  const answers = {
    "/api/v1/scheduled": "private, no-store",
    "/api/v1/nothing": "private, no-store",
    "/api/v1/live": "private, no-store",
    "/health": "private, no-store",
    "/media/nothing": "private, no-store",
    "/scheduled": "private, no-store",
    [avatar!]: "public, max-age=31536000, immutable",
  };
  const said = async (address: string, headers = {}) => {
    const { headers: answer, body } = await fetch(new URL(address, url), { headers });
    await body?.cancel();
    expect(answer.get("strict-transport-security")).toBe("max-age=31536000");
    return answer.get("cache-control");
  };
  for (const [address, keep] of Object.entries(answers))
    expect([address, await said(address, { cookie })]).toEqual([address, keep]);
  // Whoever has no account can go back to a page in no time.
  expect(await said("/")).toBe("private, no-cache");
});

test("no address leads to a file that is not an upload", async () => {
  const key = `${"0".repeat(40)}.webp`;
  for (const name of [
    "../package.json",
    "..%2fpackage.json",
    "%2e%2e%2f%2e%2e%2fpackage.json",
    "..%5cpackage.json",
    `${key}%00.txt`,
    `..%2f${key}`,
    key.toUpperCase(),
    key,
  ]) {
    const got = await fetch(`${url}/media/${name}`);
    expect([name, got.status]).toEqual([name, 404]);
    expect(await got.text()).not.toContain('"private"');
    const put = await fetch(`${url}/api/upload/${name}?bytes=1&until=99999999999999&sign=00`, {
      method: "PUT",
      body: "x",
    });
    expect([name, [403, 404].includes(put.status)]).toEqual([name, true]);
  }
});

test("the local tools only work on a developer's machine, and only from this site", async () => {
  const cookie = await signIn("samwhitlock");
  expect(await apiWith(cookie).me.get()).toMatchObject({ person: { handle: "samwhitlock" } });
  const asSam = { action: "sign-in", handle: "samwhitlock" };
  for (const [name, value] of [
    ["sec-fetch-site", "cross-site"],
    ["origin", "https://example.org"],
  ] as const)
    expect((await post(`${url}/api/local`, asSam, { [name]: value })).status).toBe(403);

  // Someone new starts without a profile, like after a first sign-in at Clerk.
  const start = await post(`${url}/api/local`, { action: "newcomer" });
  const newcomer = start.headers.get("set-cookie")!.split(";")[0]!;
  const empty = { handle: "", name: "", avatar: null };
  expect(await apiWith(newcomer).me.get()).toMatchObject({ person: null, setup: empty });
  await apiWith(newcomer).me.setup({ handle: "just_arrived", name: "New" });
  const arrived = { person: { handle: "just_arrived", avatar: null }, setup: null };
  expect(await apiWith(newcomer).me.get()).toMatchObject(arrived);
  await apiWith(newcomer).me.remove({ handle: "just_arrived" });

  // As it is in production, where nobody sets LOCAL_TOOLS.
  const clerk = await startClerk();
  const production = await startServer({
    DATABASE_URL: world.url,
    LOCAL_TOOLS: "",
    APP_URL: "https://our.example.org",
    ...clerk.env,
  });
  expect((await fetch(`${production.url}/api/local`)).status).toBe(404);
  for (const action of [asSam, { action: "newcomer" }]) {
    const answer = await post(`${production.url}/api/local`, action);
    expect([answer.status, answer.headers.get("set-cookie")]).toEqual([404, null]);
  }
  for (const known of [cookie, newcomer]) {
    const me = await fetch(`${production.url}/api/v1/me`, { headers: { cookie: known } });
    expect(await me.json()).toMatchObject({
      person: null,
      setup: null,
      features: { local: false },
    });
  }
  const drafts = await fetch(`${production.url}/api/v1/drafts`, { headers: { cookie } });
  expect(drafts.status).toBe(401);
  clerk.close();
});
