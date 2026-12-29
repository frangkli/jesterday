import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  visualViewport?.addEventListener("resize", listener);
  visualViewport?.addEventListener("scroll", listener);
  return () => {
    visualViewport?.removeEventListener("resize", listener);
    visualViewport?.removeEventListener("scroll", listener);
  };
}

const height = () =>
  Math.round((visualViewport?.height ?? innerHeight) * (visualViewport?.scale ?? 1));
/** More than the bar at the bottom of an iPhone takes, and less than any keyboard. */
const KEYBOARD_PX = 50;
const hasKeyboard = () => document.documentElement.clientHeight - height() > KEYBOARD_PX;
/**
 * How far iPhones moved the view to keep a field in sight. Zooming in moves it too, but then things
 * should stay where they are on the page.
 */
const top = () =>
  hasKeyboard() && visualViewport?.scale === 1 ? Math.round(visualViewport.offsetTop) : 0;

/** How much of the foot of the page is under the keyboard. Nothing, where the page is resized for it. */
export const useCovered = () =>
  useSyncExternalStore(
    subscribe,
    () => (hasKeyboard() ? document.documentElement.clientHeight - top() - height() : 0),
    () => 0,
  );

/** The part of the screen above the keyboard, as a style. iPhones don't resize the page for it. */
export function useVisibleArea() {
  const isCovered = useSyncExternalStore(subscribe, hasKeyboard, () => false);
  return {
    height: useSyncExternalStore(subscribe, height, () => 0),
    top: useSyncExternalStore(subscribe, top, () => 0),
    // They also go on asking for room for the bar at the bottom, which is under the keyboard by then.
    "--safe-bottom": isCovered ? "0px" : "env(safe-area-inset-bottom)",
  };
}
