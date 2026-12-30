declare global {
  interface Window {
    /** The last button that was pressed before what it does was there. */
    earlyClick?: HTMLElement | null;
    /** From here on React hears of every click. */
    isAlive?: boolean;
  }
}

/**
 * On a slow connection people are faster than the first script, so this is in the first HTML. A press
 * is kept until the page is alive, and hidden from everything else, so that it counts once. Menus and
 * dialogs come in files of their own after that, and a press on what opens one is kept for that long.
 * Once they are there the button says whether it is open, and its presses are no longer kept.
 */
export const REMEMBER_CLICK = `addEventListener("click",(event)=>{
window.earlyClick=event.target.closest(window.isAlive?"[aria-haspopup]:not([aria-expanded])":"button");
if(!window.earlyClick||window.isAlive)return;
event.stopImmediatePropagation();
event.preventDefault();
},true)`;

/** Call it when more can be pressed or opened than before. In the next frame its buttons know of it. */
export function replayClick() {
  window.isAlive = true;
  requestAnimationFrame(() => {
    // A button of what is still on its way doesn’t say yet whether it is open.
    if (window.earlyClick?.matches(":not([aria-haspopup]), [aria-expanded=false]"))
      window.earlyClick.click();
  });
}

/** Call it when something opens, or what was pressed before that would open over it later. */
export function forgetClick() {
  window.earlyClick = null;
}
