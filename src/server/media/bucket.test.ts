import http from "node:http";

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";

import { bucket } from "./bucket.ts";
import { newKey } from "./file.ts";

const settings = vi.hoisted(() => ({
  BUCKET_ENDPOINT: "https://s3.example.org",
  BUCKET_NAME: "photos",
  BUCKET_REGION: "auto",
  BUCKET_KEY_ID: "id",
  BUCKET_SECRET: "secret",
  BUCKET_PATH_STYLE: false,
}));
vi.mock("../env.ts", () => ({ env: () => settings }));

/** Files by their whole address, for a service that only knows the bucket called "photos". */
let stored: Map<string, { type: string; body: Buffer }>;
let isDown = false;
async function respond(request: http.IncomingMessage, response: http.ServerResponse) {
  const address = `${String(request.headers["x-host"])}${request.url!.split("?")[0]}`;
  const body = Buffer.concat(await request.toArray());
  const file = stored.get(address);
  if (isDown) response.writeHead(503);
  else if (!address.includes("photos")) response.writeHead(404);
  else if (request.method === "PUT")
    stored.set(address, { type: request.headers["content-type"]!, body });
  else if (request.method === "DELETE") response.writeHead(stored.delete(address) ? 204 : 404);
  else if (file) response.writeHead(200, { "content-type": file.type });
  else response.writeHead(404);
  response.end(request.method === "GET" ? file?.body : undefined);
}
const server = http.createServer((request, response) => void respond(request, response));

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const { fetch } = globalThis;
  // Every name leads to the small server above.
  vi.stubGlobal("fetch", async (input: string | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const headers = new Headers(request.headers);
    headers.set("x-host", url.host);
    const { method } = request;
    const body = method === "PUT" ? await request.arrayBuffer() : null;
    return fetch(`http://127.0.0.1:${address.port}${url.pathname}`, { method, headers, body });
  });
});
beforeEach(() => {
  stored = new Map();
});
afterEach(() => {
  isDown = false;
  vi.useRealTimers();
  Object.assign(settings, { BUCKET_NAME: "photos", BUCKET_PATH_STYLE: false });
});
afterAll(() => {
  vi.unstubAllGlobals();
  server.close();
});

const PHOTO = new Uint8Array([1, 2, 3, 4]);
const locationOf = async (key: string) => {
  const answer = await bucket().serve(key, "image/webp", new Request("https://our.example.org"));
  expect(answer.status).toBe(302);
  return new URL(answer.headers.get("location")!);
};

test.each([
  ["in front of the host", "https://s3.example.org", false, "photos.s3.example.org/"],
  ["in the path", "https://s3.example.org", true, "s3.example.org/photos/"],
  [
    "after another path",
    "https://a.example.org/storage/s3/",
    true,
    "a.example.org/storage/s3/photos/",
  ],
])(
  "a file comes, is seen and goes, with the bucket %s",
  async (_where, endpoint, inPath, place) => {
    Object.assign(settings, { BUCKET_ENDPOINT: endpoint, BUCKET_PATH_STYLE: inPath });
    const files = bucket();
    const [saved, sent] = [newKey("image/webp"), newKey("image/webp")];
    await files.save(saved, "image/webp", PHOTO);
    // The way a browser does it.
    const headers = { "content-type": "image/webp" };
    await fetch(await files.uploadUrl(sent, "image/webp", 4), {
      method: "PUT",
      body: PHOTO,
      headers,
    });
    expect([...stored.keys()]).toEqual([place + saved, place + sent]);
    for (const key of [saved, sent]) {
      expect(await files.has(key)).toBe(true);
      const seen = await fetch(await locationOf(key));
      expect(seen.headers.get("content-type")).toBe("image/webp");
      expect(new Uint8Array(await seen.arrayBuffer())).toEqual(PHOTO);
      await files.remove(key);
      expect(await files.has(key)).toBe(false);
      await files.remove(key);
    }
  },
);

test("an upload address is for one file of one size and type, for a quarter of an hour", async () => {
  const { searchParams } = new URL(await bucket().uploadUrl(newKey("image/webp"), "image/webp", 4));
  expect(searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
  expect(searchParams.get("X-Amz-Expires")).toBe("900");
});

test("a file has one address all day, which outlives what browsers keep of it", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const key = newKey("image/webp");
  const at = (time: string) => {
    vi.setSystemTime(time);
    return locationOf(key);
  };
  const morning = await at("2026-12-28T00:00:01Z");
  expect((await at("2026-12-28T23:59:59Z")).href).toBe(morning.href);
  expect((await at("2026-12-29T00:00:01Z")).href).not.toBe(morning.href);
  expect(morning.searchParams.get("X-Amz-Date")).toBe("20261228T000000Z");
  expect(morning.searchParams.get("X-Amz-Expires")).toBe("172800");
  // Some services read a plus as a plus.
  expect(morning.search).not.toContain("+");
});

test("a bucket that is missing or broken is not taken for one without the file", async () => {
  const key = newKey("image/webp");
  settings.BUCKET_NAME = "videos";
  await expect(bucket().save(key, "image/webp", PHOTO)).rejects.toThrow("no bucket called videos");
  isDown = true;
  await expect(bucket().has(key)).rejects.toThrow("The bucket answered 503 to HEAD");
});
