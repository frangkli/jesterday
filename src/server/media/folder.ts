import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { openAsBlob } from "node:fs";
import { access, link, mkdir, open, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../env.ts";
import { type FileType, HEAD_BYTES, realType } from "./file.ts";
import type { Storage } from "./storage.ts";

const UPLOAD_MINUTES = 15;

const fileOf = (key: string) => path.resolve(env().MEDIA_DIR, key);

/** Every server process already shares the database address, so there is no other secret to set up. */
const sign = (key: string, bytes: number, until: number) =>
  createHmac("sha256", env().DATABASE_URL).update(`upload ${key} ${bytes} ${until}`).digest("hex");

/** How many bytes this address allows for this key, or null when we did not write it or it is too old. */
export function allowedBytes(key: string, url: URL): number | null {
  const [bytes, until] = [
    Number(url.searchParams.get("bytes")),
    Number(url.searchParams.get("until")),
  ];
  const given = Buffer.from(url.searchParams.get("sign") ?? "");
  const real = Buffer.from(sign(key, bytes, until));
  const valid = given.length === real.length && timingSafeEqual(given, real);
  return valid && until > Date.now() ? bytes : null;
}

/** Writes next to the final place, for `settle` to put it there when whole: half a file is never served. */
async function writeWhole(
  key: string,
  write: (file: string) => Promise<void>,
  settle: (from: string, to: string) => Promise<void>,
) {
  const partial = `${fileOf(key)}.${randomUUID()}`;
  await mkdir(path.dirname(partial), { recursive: true });
  try {
    await write(partial);
    await settle(partial, fileOf(key));
  } finally {
    await rm(partial, { force: true });
  }
}

/** The first file stays, or people could change a photo that others have already seen. */
const keepFirst = (from: string, to: string) =>
  link(from, to).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "EEXIST") throw error;
  });

export class BadUpload extends Error {}

/** Writes an upload while it arrives, and refuses it as soon as it is too big or not what it claims. */
export async function receive(
  key: string,
  { type, bytes }: { type: FileType; bytes: number },
  body: AsyncIterable<Uint8Array>,
) {
  const write = async (partial: string) => {
    await using file = await open(partial, "wx");
    let head = new Uint8Array();
    let received = 0;
    for await (const chunk of body) {
      received += chunk.length;
      if (received > bytes) throw new BadUpload("The file is bigger than you said.");
      if (head.length < HEAD_BYTES) {
        head = Buffer.concat([head, chunk.subarray(0, HEAD_BYTES)]);
        if (head.length >= HEAD_BYTES && realType(head) !== type) break;
      }
      await file.writeFile(chunk);
    }
    if (realType(head) !== type) throw new BadUpload("The file isn’t what its type says.");
    if (received !== bytes) throw new BadUpload("The file is smaller than you said.");
  };
  await writeWhole(key, write, keepFirst);
}

/** The part a `Range` header asks for. Null means the whole file, which is always a correct answer. */
function wantedRange(header: string | null, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match || (match[1] === "" && match[2] === "")) return null;
  const [first, last] = [match[1]!, match[2]!];
  // `-500` is the last 500 bytes.
  const start = first === "" ? Math.max(0, size - Number(last)) : Number(first);
  const end = first === "" || last === "" ? size : Math.min(Number(last) + 1, size);
  return { start, end };
}

/** Files in a folder on this machine, sent and received by our own server. */
export const folder = (): Storage => ({
  async uploadUrl(key, _type, bytes) {
    const until = Date.now() + UPLOAD_MINUTES * 60_000;
    return `/api/upload/${key}?bytes=${bytes}&until=${until}&sign=${sign(key, bytes, until)}`;
  },
  async save(key, _type, data) {
    await writeWhole(key, (partial) => writeFile(partial, data), rename);
  },
  has: (key) =>
    access(fileOf(key)).then(
      () => true,
      () => false,
    ),
  remove: (key) => rm(fileOf(key), { force: true }),

  async serve(key, type, request) {
    // Throws at once, not later, when there is no such file.
    const file = await Promise.try(() => openAsBlob(fileOf(key))).catch(() => null);
    if (!file) return new Response("Not found", { status: 404 });
    const headers = new Headers({
      "content-type": type,
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=31536000, immutable",
      // Even if a file slips through that is not what it says, it can't run anything.
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    });
    const range = wantedRange(request.headers.get("range"), file.size);
    if (range && range.start >= range.end) {
      headers.set("content-range", `bytes */${file.size}`);
      return new Response(null, { status: 416, headers });
    }
    const { start, end } = range ?? { start: 0, end: file.size };
    if (range) headers.set("content-range", `bytes ${start}-${end - 1}/${file.size}`);
    headers.set("content-length", String(end - start));
    const body = request.method === "HEAD" ? null : file.slice(start, end);
    return new Response(body, { status: range ? 206 : 200, headers });
  },
});
