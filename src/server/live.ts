import { EventPublisher } from "@orpc/server";

import type { LiveEvent } from "#/shared/contract.ts";

import { type BusMessage, subscribe } from "./bus.ts";
import type { Viewer } from "./people/read.ts";

// One batch of due posts arrives all at once. Beyond this many a page would silently miss some, and
// the default is 100. They are shared between pages, so waiting ones cost next to nothing.
const publisher = new EventPublisher<{ message: BusMessage }>({ maxBufferedEvents: 10_000 });
subscribe((message) => publisher.publish("message", message));

let stopping = new AbortController();

/** One open page. Starts with `resync`: Postgres does not store NOTIFY, so every (re)connect fetches again. */
export async function* liveEvents(
  viewer: Viewer,
  signal?: AbortSignal,
): AsyncGenerator<LiveEvent, void> {
  const stop = AbortSignal.any([stopping.signal, ...(signal ? [signal] : [])]);
  const messages = publisher.subscribe("message", { signal: stop });
  yield { kind: "resync" };
  try {
    for await (const message of messages) {
      if (!("to" in message)) yield message;
      else if (message.to === viewer) yield { kind: message.kind };
    }
  } catch (error) {
    if (!stop.aborted) throw error;
  }
}

/** Ends every open stream, so the process can exit. */
export function closeStreams() {
  stopping.abort();
  stopping = new AbortController();
}
