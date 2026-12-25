import { useState, useSyncExternalStore } from "react";

const FLIGHT_MS = 460;
const CATCH_MS = 280;
/** Around the words. */
const EDGE = { x: 10, y: 5 };

/** How many are on their way. */
let flying = 0;
const listeners = new Set<() => void>();

function change(by: number) {
  flying += by;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What it was before the date took off, until it lands. */
export function useLanded(count: number) {
  const isFlying = useSyncExternalStore(
    subscribe,
    () => flying > 0,
    () => false,
  );
  const [landed, setLanded] = useState(count);
  if (!isFlying && landed !== count) setLanded(count);
  return landed;
}

const middleOf = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};

/**
 * Carries the date from the Post button to Scheduled in the navigation. The box you wrote in closes and
 * nothing new appears in the feed, so without this a post would seem to be gone.
 */
export function flyToScheduled(date: HTMLElement, words: string) {
  const icon = [...document.querySelectorAll("nav a[href='/scheduled'] svg")].find(
    (one) => one.getBoundingClientRect().width > 0,
  );
  if (!icon || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { left, top, width, height } = date.getBoundingClientRect();
  const [from, to] = [middleOf(date), middleOf(icon)];

  // Sideways and downwards have a curve each, so it goes there in an arc.
  const outer = document.createElement("div");
  const inner = document.createElement("div");
  outer.className = "pointer-events-none fixed z-50";
  Object.assign(outer.style, { left: `${left - EDGE.x}px`, top: `${top - EDGE.y}px` });
  inner.className =
    "flex items-center justify-center rounded-lg bg-floating text-14 font-medium text-ink shadow-floating";
  Object.assign(inner.style, {
    width: `${width + 2 * EDGE.x}px`,
    height: `${height + 2 * EDGE.y}px`,
  });
  inner.textContent = words;
  outer.append(inner);
  document.body.append(outer);

  change(1);
  const timing = { duration: FLIGHT_MS, fill: "forwards" } as const;
  outer.animate(
    { translate: ["0 0", `${to.x - from.x}px 0`] },
    { ...timing, easing: "cubic-bezier(0.45, 0, 0.25, 1)" },
  );
  const flight = inner.animate(
    {
      translate: ["0 0", `0 ${to.y - from.y}px`],
      scale: [1, 1, 0.3],
      opacity: [1, 1, 0],
      offset: [0, 0.35, 1],
    },
    { ...timing, easing: "cubic-bezier(0.3, 0, 0.5, 1)" },
  );
  flight.addEventListener("finish", () => {
    outer.remove();
    change(-1);
    icon.animate({ scale: [1, 1.2, 1] }, { duration: CATCH_MS, easing: "ease-out" });
  });
}
