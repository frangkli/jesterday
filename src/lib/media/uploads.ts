import { useSyncExternalStore } from "react";

import { api } from "#/lib/api.ts";
import { explain } from "#/lib/query-client.ts";
import type { Media } from "#/shared/contract.ts";
import { toast } from "#/ui/toast.ts";

import { preparePhoto, readVideo } from "./photo.ts";

/** Photos are decoded whole, which takes a lot of memory. */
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
  const { convertVideo } = await import("./video.ts");
  const onProgress = (share: number) => report(share * CONVERTING);
  const video = await convertVideo(file, { signal, onProgress }).catch((cause: unknown) => {
    throw new UnusableFile("This browser can’t convert that video.", { cause });
  });
  const { still, ...about } = await readVideo(video);
  return { file: video, small: still, about: { ...about, kind } };
}

/** `fetch` can't say how much of a file has gone out. */
const put = (address: string, file: Blob, signal: AbortSignal, onSent: (bytes: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const fail = () => reject(new Error("The upload was interrupted"));
    request.open("PUT", address);
    request.setRequestHeader("content-type", file.type);
    request.upload.addEventListener("progress", ({ loaded }) => onSent(loaded));
    request.addEventListener("load", () => (request.status < 300 ? resolve() : fail()));
    request.addEventListener("error", fail);
    request.addEventListener("abort", fail);
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });

async function send(file: File, shown: Media, signal: AbortSignal, report: Report) {
  const ready = await inTurn(() => getReady(file, shown, signal, report));
  signal.throwIfAborted();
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
export function startUpload(
  key: string,
  file: File,
  shown: Media,
  onDone: (key: string, saved: Media) => void,
) {
  const run = async () => {
    const abort = new AbortController();
    jobs.set(key, { progress: 0, hasFailed: false, run: () => void run(), abort });
    change(key, {});
    try {
      const saved = await send(file, shown, abort.signal, (progress) => change(key, { progress }));
      onDone(key, saved);
      drop(key);
    } catch (error) {
      if (abort.signal.aborted) return;
      change(key, { hasFailed: true });
      const words = `${FAILED[shown.kind]} didn’t upload. Check your connection and try again.`;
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

/** What is in a file, to show it at once. Rejects when this browser can't open it. */
export async function readFile(file: File): Promise<Media> {
  const url = URL.createObjectURL(file);
  const rest = { id: "", url, small: url, alt: "", color: null, poster: null, seconds: null };
  try {
    if (file.type.startsWith("video/")) {
      const { still, ...about } = await readVideo(file);
      const poster = URL.createObjectURL(still);
      return { ...rest, ...about, kind: "video", poster };
    }
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    return { ...rest, width, height, kind: file.type === "image/gif" ? "gif" : "image" };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
