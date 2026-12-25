declare global {
  interface Window {
    /** The last button that was pressed, while nothing can open yet. */
    pressedEarly?: { button: HTMLElement | null; stop: () => void };
  }
}

/**
 * Menus and dialogs come after the page, in files of their own. On a slow connection someone has
 * pressed a button by then. This runs in the first HTML and remembers it.
 */
export const REMEMBER_PRESS = `{
const early = window.pressedEarly = { button: null, stop: () => removeEventListener("click", remember, true) };
const remember = ({ target }) => { early.button = target.closest("[aria-haspopup]"); };
addEventListener("click", remember, true);
}`;

/** Presses it once more, now that it opens something. */
export function pressAgain() {
  const { button, stop } = window.pressedEarly ?? {};
  stop?.();
  if (button?.isConnected) button.click();
  delete window.pressedEarly;
}
