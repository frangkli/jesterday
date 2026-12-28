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
export const useIsPhone = media("(width < 45rem)");
/** Too narrow for a time as well as a date beside the tools. */
export const useIsNarrow = media("(width < 22.5rem)");

/** Pixels at the usual size of text, for whoever set a larger one in their browser. */
export const scaled = (px: number) =>
  (px / 16) * parseFloat(getComputedStyle(document.documentElement).fontSize);

/** True when there is no mouse, so opening a menu shouldn't also bring up the keyboard. */
export const isTouch = () => matchMedia("(pointer: coarse)").matches;
