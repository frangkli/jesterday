declare global {
  interface Window {
    /** The last button that was pressed while nothing can open yet. */
    earlyClick?: { button: HTMLElement | null; stop: () => void };
  }
}

/**
 * Menus and dialogs come in a file of their own, right after the page. Whoever is faster than that
 * gets what they pressed as soon as it is there. This is in the first HTML, because on a slow
 * connection people are also faster than the first script.
 */
export const REMEMBER_CLICK = `{
const early = window.earlyClick = { button: null, stop: () => removeEventListener("click", remember, true) };
const remember = ({ target }) => { early.button = target.closest("[aria-haspopup]"); };
addEventListener("click", remember, true);
}`;

/** Call it once everything that can be opened is there. In the next frame its buttons know of it. */
export function replayClick() {
  requestAnimationFrame(() => {
    const { button, stop } = window.earlyClick ?? {};
    stop?.();
    if (button?.isConnected) button.click();
    delete window.earlyClick;
  });
}
