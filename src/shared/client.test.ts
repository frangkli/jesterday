import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { type Api, watchLive } from "./client.ts";

const MINUTE = 60_000;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

/** How long after the start each try to connect was. */
function watch(live: () => unknown) {
  const tries: number[] = [];
  const started = Date.now();
  const stop = new AbortController();
  const connect = async () => {
    tries.push(Date.now() - started);
    return live();
  };
  // Nothing else of the API is asked for.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  void watchLive({ live: connect } as unknown as Api, () => {}, stop.signal);
  return { tries, stop: () => stop.abort() };
}

test("a page that is refused waits longer each time, up to half a minute, and not like the others", async () => {
  const pages = Array.from({ length: 50 }, () => watch(() => Promise.reject(new Error("503"))));
  await vi.advanceTimersByTimeAsync(10 * MINUTE);
  for (const { tries } of pages) {
    // One of them could be lucky. Before, there were 600.
    expect(tries.length).toBeLessThan(80);
    expect(tries[1]).toBeLessThanOrEqual(1500);
    const longest = Math.max(...tries.map((at, index) => at - (tries[index - 1] ?? 0)));
    expect(longest).toBeLessThanOrEqual(30_500);
  }
  const seconds = new Set(pages.map(({ tries }) => Math.floor(tries[8]! / 1000)));
  expect(seconds.size).toBeGreaterThan(20);

  for (const { stop } of pages) stop();
  const counts = pages.map(({ tries }) => tries.length);
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(pages.map(({ tries }) => tries.length)).toEqual(counts);
});

test("a connection that lasted is made again soon", async () => {
  let refused = 6;
  async function* lasting() {
    yield { kind: "resync" };
    await new Promise((resolve) => setTimeout(resolve, 5 * MINUTE));
  }
  const { tries, stop } = watch(() => {
    if (refused-- > 0) throw new Error("503");
    return lasting();
  });
  await vi.advanceTimersByTimeAsync(9 * MINUTE);
  expect(tries).toHaveLength(8);
  const [connected, again] = tries.slice(-2);
  expect(again! - connected! - 5 * MINUTE).toBeLessThanOrEqual(1500);
  stop();
});
