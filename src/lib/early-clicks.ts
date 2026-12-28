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
    // It only says so once there is something behind it, and then nothing was opened yet.
    if (window.earlyClick?.matches("[aria-expanded=false]")) window.earlyClick.click();
  });
}
