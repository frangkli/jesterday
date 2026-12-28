import { ORPCError } from "@orpc/client";
import { useSyncExternalStore } from "react";

import { api } from "#/lib/api.ts";
import { explain } from "#/lib/query-client.ts";
import { toast } from "#/lib/toast.ts";
import type { Media } from "#/shared/contract.ts";

import { preparePhoto } from "./photo.ts";

/** Large, and most posts have no video. */
const loadVideo = () => import("./video.ts");

/** Photos are decoded whole, which takes a lot of memory, and phones have little of it. */
const AT_ONCE = 2;

export interface Upload {
  /** From 0 to 1, getting it ready included. */
  progress: number;
  hasFailed: boolean;
}

interface Job extends Upload {
  run: () => void;
  abort: AbortController;
}

const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();

function change(key: string, changes: Partial<Job>) {
  const job = jobs.get(key);
  if (job) jobs.set(key, { ...job, ...changes });
  for (const listener of listeners) listener();
}

function drop(key: string) {
  jobs.delete(key);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const read = (key: string): Upload | undefined => jobs.get(key);
/** How far an upload is. Undefined once it is done. */
export const useUpload = (key: string) =>
  useSyncExternalStore(
    subscribe,
    () => read(key),
    () => undefined,
  );

/** Resolves once none of these is on its way, whether they made it or not. */
export function settled(keys: string[]) {
  return new Promise<void>((resolve) => {
    let stop = () => {};
    const check = () => {
      if (keys.some((key) => read(key)?.hasFailed === false)) return;
      stop();
      resolve();
    };
    stop = subscribe(check);
    check();
  });
}

const waiting: (() => void)[] = [];
let running = 0;

/** Waits for its turn, then runs. */
async function inTurn<Result>(work: () => Promise<Result>) {
  if (running >= AT_ONCE)
    await new Promise<void>((resolve) => {
      waiting.push(resolve);
    });
  running++;
  try {
    return await work();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

type Report = (progress: number) => void;
interface Ready {
  file: Blob;
  small?: Blob;
  about: Omit<Media, "id" | "url" | "small" | "poster" | "alt">;
}

/** Trying again would not help. */
class UnusableFile extends Error {}

/** The share of the time that getting a video ready takes, compared with sending it. */
const CONVERTING = 0.6;

async function getReady(
  file: File,
  shown: Media,
  signal: AbortSignal,
  report: Report,
): Promise<Ready> {
  const { kind, width, height, seconds, color } = shown;
  if (kind === "gif") return { file, about: { kind, width, height, seconds, color } };
  if (kind === "image") {
    const { large, small, ...about } = await preparePhoto(file);
    return { file: large, small, about: { ...about, kind, seconds: null } };
  }
  const { convertVideo, readVideo } = await loadVideo();
  const onProgress = (share: number) => report(share * CONVERTING);
  const video = await convertVideo(file, { signal, onProgress }).catch((cause: unknown) => {
    throw new UnusableFile("This browser can’t convert that video.", { cause });
  });
  const { still, ...about } = await readVideo(video);
  return { file: video, small: still, about: { ...about, kind } };
}

/**
 * `fetch` can't say how much of a file has gone out. Whatever keeps the files is a part of our server
 * to everyone else, so what it refuses is our failure.
 */
const put = (address: string, file: Blob, signal: AbortSignal, onSent: (bytes: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const fail = () => reject(new Error("The upload was interrupted"));
    const refuse = () => reject(new ORPCError("BAD_GATEWAY"));
    request.open("PUT", address);
    request.setRequestHeader("content-type", file.type);
    request.upload.addEventListener("progress", ({ loaded }) => onSent(loaded));
    request.addEventListener("load", () => (request.status < 300 ? resolve() : refuse()));
    request.addEventListener("error", fail);
    request.addEventListener("abort", fail);
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });

/**
 * The browser keeps a file for as long as it has an address. A photo can be in a draft, in a part that
 * someone may still bring back and in a row that is closing, so it is let go once nothing has it any more.
 */
const unused = new FinalizationRegistry<string>((address) => URL.revokeObjectURL(address));

function letGoLater(shown: Media) {
  for (const address of new Set([shown.url, shown.small, shown.poster]))
    if (address) unused.register(shown, address);
  return shown;
}

/** The photo as it will be posted takes the place of the file, which can be ten times the size. */
async function shrink(shown: Media, { file, small }: Ready): Promise<Media> {
  const image = new Image();
  image.src = URL.createObjectURL(small ?? file);
  // Decoded before it is shown, so nobody sees the change.
  await image.decode();
  return letGoLater({ ...shown, url: URL.createObjectURL(file), small: image.src });
}

/** Told what is new about a photo: what to show, and then what it is on the server. */
type OnChange = (key: string, changes: { shown: Media } | { saved: Media }) => void;

interface Sending {
  file: File;
  shown: Media;
  signal: AbortSignal;
  report: Report;
  onReady: (shown: Media) => void;
}

async function send({ file, shown, signal, report, onReady }: Sending) {
  const ready = await inTurn(() => getReady(file, shown, signal, report));
  signal.throwIfAborted();
  if (shown.kind === "image") onReady(await shrink(shown, ready));
  const {
    media,
    put: address,
    putSmall,
  } = await api.media.start(
    {
      ...ready.about,
      type: ready.file.type,
      bytes: ready.file.size,
      smallBytes: ready.small?.size,
      smallType: ready.small?.type,
    },
    { signal },
  );
  const start = shown.kind === "video" ? CONVERTING : 0;
  await Promise.all([
    put(address, ready.file, signal, (sent) =>
      report(start + (sent / ready.file.size) * (1 - start)),
    ),
    ready.small && putSmall && put(putSmall, ready.small, signal, () => {}),
  ]);
  return media;
}

const FAILED = { image: "A photo", gif: "A GIF", video: "A video" };

/** Gets a file ready and sends it. If that fails it waits for `retryUpload`. */
export function startUpload(key: string, file: File, shown: Media, onChange: OnChange) {
  const run = async () => {
    const abort = new AbortController();
    jobs.set(key, { progress: 0, hasFailed: false, run: () => void run(), abort });
    change(key, {});
    try {
      const saved = await send({
        file,
        shown,
        signal: abort.signal,
        report: (progress) => change(key, { progress }),
        onReady: (ready) => onChange(key, { shown: ready }),
      });
      onChange(key, { saved });
      drop(key);
    } catch (error) {
      if (abort.signal.aborted) return;
      change(key, { hasFailed: true });
      const words = `${FAILED[shown.kind]} didn’t upload.`;
      const text = error instanceof UnusableFile ? error.message : explain(error, words);
      toast(text, undefined, "note");
    }
  };
  void run();
}

export const retryUpload = (key: string) => jobs.get(key)?.run();

export function cancelUpload(key: string) {
  jobs.get(key)?.abort.abort();
  drop(key);
}

/* Files, before they are uploads */

/** What the file picker offers. iPhones turn their own photos into JPEG for a list like this. */
export const ACCEPTED = "image/jpeg,image/png,image/webp,image/avif,image/gif,video/*";

async function look(file: File): Promise<Media> {
  const url = URL.createObjectURL(file);
  const rest = { id: "", url, small: url, alt: "", color: null, poster: null, seconds: null };
  try {
    if (file.type.startsWith("video/")) {
      const { readVideo } = await loadVideo();
      const { still, ...about } = await readVideo(file);
      const poster = URL.createObjectURL(still);
      return letGoLater({ ...rest, ...about, kind: "video", poster });
    }
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const kind = file.type === "image/gif" ? "gif" : "image";
    return letGoLater({ ...rest, width, height, kind });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/** What is in a file, to show it at once. Rejects when this browser can't open it. */
export const readFile = (file: File) => inTurn(() => look(file));
