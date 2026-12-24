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
/** Zooming in moves the view too, but then things should stay where they are on the page. */
const top = () => (visualViewport?.scale === 1 ? Math.round(visualViewport.offsetTop) : 0);

/** The part of the screen above the keyboard. iPhones don't resize the page when it opens. */
export function useVisibleArea() {
  return {
    height: useSyncExternalStore(subscribe, height, () => 0),
    top: useSyncExternalStore(subscribe, top, () => 0),
  };
}
