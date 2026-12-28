import { EventPublisher } from "@orpc/server";

import type { LiveEvent } from "#/shared/contract.ts";

import { type BusEvent, type BusMessage, subscribe } from "./bus.ts";
import type { Viewer } from "./people/read.ts";

type CountsEvent = Extract<BusEvent, { kind: "counts" }>;
type Message =
  | Exclude<BusMessage, CountsEvent>
  | { kind: "counts"; posts: Omit<CountsEvent, "kind">[] };

// One batch of due posts arrives all at once. Beyond this many a page would silently miss some, and
// the default is 100. They are shared between pages, so waiting ones cost next to nothing.
const publisher = new EventPublisher<{ message: Message }>({ maxBufferedEvents: 10_000 });

/** Every like goes to every open page. Together, once in this time, that costs a fraction. */
const COUNTS_MS = 1_000;
let changed = new Map<string, CountsEvent["counts"]>();

function sendCounts() {
  const posts = Array.from(changed, ([id, counts]) => ({ id, counts }));
  changed = new Map();
  publisher.publish("message", { kind: "counts", posts });
}

subscribe((message) => {
  if (message.kind !== "counts") {
    publisher.publish("message", message);
    return;
  }
  if (changed.size === 0) setTimeout(sendCounts, COUNTS_MS).unref();
  changed.set(message.id, { ...changed.get(message.id), ...message.counts });
});

let stopping = new AbortController();
export const isStopping = () => stopping.signal.aborted;

/** One open page. Starts with `resync`: Postgres does not store NOTIFY, so every (re)connect fetches again. */
export async function* liveEvents(
  viewer: Viewer,
  signal?: AbortSignal,
): AsyncGenerator<LiveEvent, void> {
  const stop = AbortSignal.any([stopping.signal, ...(signal ? [signal] : [])]);
  // The page tries again a second later, and finds the next server.
  if (stop.aborted) return;
  const messages = publisher.subscribe("message", { signal: stop });
  yield { kind: "resync" };
  try {
    for await (const message of messages) {
      if (!("to" in message)) yield message;
      else if (message.to === viewer) {
        const { to: _, ...event } = message;
        yield event;
      }
    }
  } catch (error) {
    if (!stop.aborted) throw error;
  }
}

/** Ends every open stream and starts no more, so the process can exit. */
export const closeStreams = () => stopping.abort();

/** While developing, a server that stopped starts again in the same process. */
export function openStreams() {
  stopping = new AbortController();
}
