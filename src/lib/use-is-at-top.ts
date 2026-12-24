import { useSyncExternalStore } from "react";

/** Closer to the top than this, someone sees what comes in there. */
const NEAR = 120;

function subscribe(listener: () => void) {
  addEventListener("scroll", listener, { passive: true });
  return () => removeEventListener("scroll", listener);
}

export const useIsAtTop = () =>
  useSyncExternalStore(
    subscribe,
    () => scrollY < NEAR,
    () => true,
  );
