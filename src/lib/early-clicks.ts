declare global {
  interface Window {
    /** The last thing that was pressed, when it is a button that opens something. */
    earlyClick?: HTMLElement | null;
  }
}

/**
 * Menus and dialogs come in files of their own, right after the page. Whoever is faster than that
 * gets what they pressed as soon as it is there. This is in the first HTML, because on a slow
 * connection people are also faster than the first script.
 */
export const REMEMBER_CLICK =
  'addEventListener("click",({target})=>{window.earlyClick=target.closest("[aria-haspopup]")},true)';

/** Call it when more can be opened than before. In the next frame its buttons know of it. */
export function replayClick() {
  requestAnimationFrame(() => {
    // A button of what is still on its way doesn’t say yet whether it is open.
    if (window.earlyClick?.matches("[aria-expanded=false]")) window.earlyClick.click();
  });
}

/** Call it when something opens, or it would open again as the next file comes. */
export function forgetClick() {
  window.earlyClick = null;
}
