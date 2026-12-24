import { useSyncExternalStore } from "react";

function media(text: string) {
  let query: MediaQueryList | undefined;
  const read = () => (query ??= matchMedia(text));
  const subscribe = (listener: () => void) => {
    read().addEventListener("change", listener);
    return () => read().removeEventListener("change", listener);
  };
  // The server can't know, so what must look right in the first HTML goes by CSS instead.
  return () =>
    useSyncExternalStore(
      subscribe,
      () => read().matches,
      () => false,
    );
}

/** The one-column layout, with the bar at the bottom. */
export const useIsPhone = media("(max-width: 719.98px)");
/** Too narrow for a time as well as a date beside the tools. */
export const useIsNarrow = media("(max-width: 359.98px)");

/** True when there is no mouse, so opening a menu shouldn't also bring up the keyboard. */
export const isTouch = () => matchMedia("(pointer: coarse)").matches;
