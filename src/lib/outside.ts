import { useSyncExternalStore } from "react";

/**
 * For what is kept outside React and shown in several places. Say `changed` after every change, and
 * whatever shows it with `useValue` is drawn again.
 */
export function createOutside() {
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    subscribe,
    changed: () => {
      for (const listener of listeners) listener();
    },
    /** What `read` gives has to stay the same thing until it changes. The first HTML shows `first`. */
    useValue: <Value>(read: () => Value, first: Value) =>
      useSyncExternalStore(subscribe, read, () => first),
  };
}
