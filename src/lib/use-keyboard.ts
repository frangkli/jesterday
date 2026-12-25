import { useSyncExternalStore } from "react";

/** The least a keyboard takes. What comes and goes with the browser's own bars is less. */
const LEAST = 140;

/** The window at its tallest, as wide as it is now. */
const full = { width: 0, height: 0 };
let isOpen = false;

function measure() {
  if (innerWidth !== full.width || innerHeight > full.height)
    Object.assign(full, { width: innerWidth, height: innerHeight });
  isOpen =
    full.height - innerHeight > LEAST &&
    document.activeElement?.matches("input, textarea") === true;
}

function subscribe(listener: () => void) {
  measure();
  const onResize = () => {
    measure();
    listener();
  };
  addEventListener("resize", onResize);
  return () => removeEventListener("resize", onResize);
}

/**
 * Whether the keyboard has taken the lower part of the page, as it does on Android. On an iPhone it
 * lies over the page instead.
 */
export const useIsKeyboardOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => isOpen,
    () => false,
  );
