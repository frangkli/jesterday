import { readdir, readFile } from "node:fs/promises";

import { sql } from "kysely";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

import type { Media } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { createWorld, type World } from "../../../test/world.ts";
import { cleanUp } from "./clean-up.ts";
import { newKey, realType, typeOf } from "./file.ts";
import { allowedBytes, receive } from "./folder.ts";
import { letGo, storage } from "./storage.ts";

const photo = new Uint8Array(await readFile("sample/photos/birds.webp"));
let world: World;
let ann: string;
beforeAll(async () => {
  process.env.UPLOAD_MB_PER_DAY = "350";
  world = await createWorld();
  ann = await world.person("ann");
});
afterAll(() => world.end());

const start = (more: { kind?: Media["kind"]; type?: string; bytes?: number; seconds?: number }) =>
  world.as(ann).media.start({
    kind: "image",
    type: "image/webp",
    bytes: photo.length,
    width: 9,
    height: 6,
    ...more,
  });
const keyOf = (address: string) => address.split("/").at(-1)!.split("?")[0]!;
/** What the upload route does. */
async function send(address: string, body: Uint8Array) {
  const key = keyOf(address);
  const bytes = allowedBytes(key, new URL(address, "http://here"));
  if (bytes === null) throw new Error("refused");
  async function* pieces() {
    for (let at = 0; at < body.length; at += 7) yield body.subarray(at, at + 7);
  }
  await receive(key, { type: typeOf(key)!, bytes }, pieces());
}
const read = (url: string, range?: string) => {
  const key = keyOf(url);
  const headers = new Headers(range ? { range } : {});
  return storage().serve(key, typeOf(key)!, new Request("http://here", { headers }));
};

test("an upload arrives whole, and a player can ask for a part of it", async () => {
  const { media, put } = await start({});
  expect(await storage().has(keyOf(media.url))).toBe(false);
  expect((await read(media.url)).status).toBe(404);
  await send(put, photo);

  const whole = await read(media.url);
  expect(whole.status).toBe(200);
  expect(whole.headers.get("content-type")).toBe("image/webp");
  // What is under a key never changes.
  expect(whole.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect(new Uint8Array(await whole.arrayBuffer())).toEqual(photo);

  const cases: [range: string, status: number, answer: string, bytes: Uint8Array][] = [
    ["bytes=0-1", 206, `bytes 0-1/${photo.length}`, photo.subarray(0, 2)],
    ["bytes=100-", 206, `bytes 100-${photo.length - 1}/${photo.length}`, photo.subarray(100)],
    [
      "bytes=-5",
      206,
      `bytes ${photo.length - 5}-${photo.length - 1}/${photo.length}`,
      photo.subarray(-5),
    ],
    [`bytes=${photo.length}-`, 416, `bytes */${photo.length}`, new Uint8Array()],
  ];
  for (const [range, status, answer, bytes] of cases) {
    const part = await read(media.url, range);
    expect([range, part.status, part.headers.get("content-range")]).toEqual([
      range,
      status,
      answer,
    ]);
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(bytes);
  }
});

test("what was not announced is refused, and leaves nothing behind", async () => {
  const files = () => readdir(process.env.MEDIA_DIR!);
  const before = await files();
  const { put } = await start({});
  await expect(send(put, new Uint8Array([...photo, 0]))).rejects.toThrow("bigger");
  await expect(send(put, photo.subarray(0, 50))).rejects.toThrow("smaller");
  await expect(send(put, new TextEncoder().encode("<script>alert(1)</script>"))).rejects.toThrow(
    "type",
  );
  await expect(send(put.replace("bytes=", "bytes=9"), photo)).rejects.toThrow("refused");
  const other = await start({});
  await expect(send(put.replace(keyOf(put), keyOf(other.put)), photo)).rejects.toThrow("refused");
  expect(await files()).toEqual(before);
});

test("an address to upload to is good for 15 minutes", async () => {
  const { put } = await start({});
  const now = Date.now();
  const clock = vi.spyOn(Date, "now");
  const isGoodAfter = (minutes: number) => {
    clock.mockReturnValue(now + minutes * 60_000);
    return allowedBytes(keyOf(put), new URL(put, "http://here")) !== null;
  };
  expect([14, 16].map(isGoodAfter)).toEqual([true, false]);
  clock.mockRestore();
});

test("sending a file again changes nothing", async () => {
  const { media, put } = await start({});
  await send(put, photo);
  const other = Uint8Array.from(photo, (byte, index) => (index < 100 ? byte : 0));
  await send(put, other);
  const kept = await read(media.url);
  expect(new Uint8Array(await kept.arrayBuffer())).toEqual(new Uint8Array(photo));
  expect((await readdir(process.env.MEDIA_DIR!)).filter((name) => name.length > 50)).toEqual([]);
});

test("kinds, sizes and the number of uploads have limits", async () => {
  await expect(start({ kind: "video", type: "image/webp" })).rejects.toThrow("can’t be posted");
  await expect(start({ bytes: 26 * 1024 * 1024 })).rejects.toThrow("25 MB");
  await expect(start({ kind: "video", type: "video/mp4", seconds: 200 })).rejects.toThrow(
    "140 seconds",
  );
  await expect(start({ kind: "video", type: "video/mp4", seconds: -1 })).rejects.toThrow("140");
  const bob = await world.person("bob");
  await sql`
    INSERT INTO media (id, owner_id, kind, type, key, bytes, width, height)
    SELECT n, ${bob}, 'image', 'image/webp', n, 1, 1, 1 FROM generate_series(1, 1000) AS n`.execute(
    world.db,
  );
  await expect(
    world.as(bob).media.start({ kind: "image", type: "image/webp", bytes: 9, width: 9, height: 6 }),
  ).rejects.toThrow("in an hour");

  const cat = world.as(await world.person("cat"));
  const video = {
    kind: "video",
    type: "video/mp4",
    bytes: 100 * 1024 * 1024,
    width: 9,
    height: 6,
    seconds: 100,
  } as const;
  const sent = await Promise.allSettled(Array.from({ length: 10 }, () => cat.media.start(video)));
  expect(sent.filter(({ status }) => status === "fulfilled")).toHaveLength(3);
  await expect(cat.media.start(video)).rejects.toThrow("tomorrow");
});

test("uploads nobody used for a day are cleaned up, but not those in a draft", async () => {
  const [left, drafted, fresh] = [await start({}), await start({}), await start({})];
  for (const { put } of [left, drafted, fresh]) await send(put, photo);
  await sql`UPDATE media SET created_at = now() - interval '25 hours' WHERE id = ANY(${[left.media.id, drafted.media.id]})`.execute(
    world.db,
  );
  const body = { parts: [{ text: "", media: [drafted.media], poll: null }] };
  await world.db
    .insertInto("drafts")
    .values({ id: newId(), userId: ann, body: JSON.stringify(body) })
    .execute();
  await cleanUp(world.db);
  const kept = [left, drafted, fresh].map(({ media }) => storage().has(keyOf(media.url)));
  expect(await Promise.all(kept)).toEqual([false, true, true]);
});

test("a file that can never be deleted doesn’t keep the others", async () => {
  const keys = Array.from({ length: 50 }, () => newKey("image/webp"));
  await letGo(world.db, keys);
  const error = vi.spyOn(console, "error").mockReturnValue();
  const remove = vi.spyOn(storage(), "remove").mockImplementation(async (key) => {
    if (key === keys[0]) throw new Error("Not this one");
  });
  await cleanUp(world.db);
  expect(await world.db.selectFrom("leftToDelete").select("key").execute()).toEqual([
    { key: keys[0] },
  ]);

  // Nobody waits long for storage that is away.
  remove.mockClear().mockRejectedValue(new Error("The bucket is away"));
  await letGo(world.db, keys);
  await cleanUp(world.db);
  expect(remove).toHaveBeenCalledTimes(20);
  remove.mockRestore();
  error.mockRestore();
});

test("a GIF from KLIPY is posted from where it is, and nothing from anywhere else", async () => {
  const [url, still] = ["https://static.klipy.com/ii/a.mp4?x=1", "https://static2.klipy.com/a.jpg"];
  const { media, posts } = world.as(ann);
  const pick = (address: string) => media.gif({ url: address, width: 4, height: 3 });
  const gif = await media.gif({ url, still, width: 498, height: 280 });
  expect(gif).toMatchObject({ kind: "gif", url, small: url, poster: still, width: 498 });
  // Two people can pick the same one.
  await pick(url);
  const dueAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const { id, post } = await posts.schedule({
    id: newId(),
    parts: [{ text: "", media: [{ id: gif.id, alt: "Hello" }] }],
    dueAt,
  });
  expect(post).toMatchObject({ parts: [{ media: [{ ...gif, alt: "Hello" }] }] });
  await posts.remove({ id });

  for (const address of [
    "http://static.klipy.com/a.mp4",
    "https://klipy.com/a.mp4",
    "https://static.klipy.com.example.org/a.mp4",
    "https://static.klipy.com@example.org/a.mp4",
    "https://me:you@static.klipy.com/a.mp4",
    "https://static.klipy.com:8443/a.mp4",
    "https://example.org/https://static.klipy.com/a.mp4",
    "//static.klipy.com/a.mp4",
    "javascript:alert(1)",
    "a.mp4",
  ]) {
    await expect(pick(address)).rejects.toThrow("KLIPY");
    await expect(media.gif({ url, still: address, width: 4, height: 3 })).rejects.toThrow("KLIPY");
  }
});

test("the first bytes say what a file is", () => {
  const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  expect(realType(bytes("\u00FF\u00D8\u00FF\u00E0..............."))).toBe("image/jpeg");
  expect(realType(bytes("\0\0\0\u0020ftypisom........"))).toBe("video/mp4");
  expect(realType(bytes("\0\0\0\u0020ftypavif........"))).toBe("image/avif");
  expect(realType(bytes("\0\0\0\u0020ftypheic........"))).toBeNull();
  expect(realType(bytes("<svg xmlns='http://www"))).toBeNull();
});
