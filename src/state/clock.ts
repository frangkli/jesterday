import { createContext, use, useSyncExternalStore } from "react";

import { readCookie } from "#/lib/cookies.ts";
import type { Clock } from "#/lib/dates.ts";

const TICK_MS = 20_000;

function isTimeZone(name: string) {
  try {
    return Boolean(new Intl.DateTimeFormat("en-US", { timeZone: name }));
  } catch {
    return false;
  }
}

/** What the server goes by. The browser starts with the same, so both write the same words. */
export function readClock(): Clock {
  const timeZone = readCookie("time-zone");
  return { now: new Date(), timeZone: timeZone && isTimeZone(timeZone) ? timeZone : "UTC" };
}

export const FirstClock = createContext<Clock>({ now: new Date(0), timeZone: "UTC" });

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let current: Clock | undefined;

const deviceClock = (): Clock => ({
  now: new Date(),
  timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
});

function tick() {
  if (document.hidden) return;
  current = deviceClock();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
    current = undefined;
  };
}

/** The current time, a few times a minute. Use it in the smallest component that shows a date. */
export function useClock(): Clock {
  const first = use(FirstClock);
  return useSyncExternalStore(
    subscribe,
    () => (current ??= deviceClock()),
    () => first,
  );
}
