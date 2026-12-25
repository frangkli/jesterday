/*
 * Menus and dialogs come in a file of their own, right after the page. Whoever is faster than that
 * gets what they pressed as soon as it is there.
 */
let pressed: HTMLElement | null = null;

const remember = ({ target }: MouseEvent) => {
  pressed = target instanceof Element ? target.closest<HTMLElement>("[aria-haspopup]") : null;
};

/** Call it as early as there is a script. */
export const rememberClicks = () => addEventListener("click", remember, { capture: true });

/** Call it once everything that can be opened is there. In the next frame its buttons know of it. */
export function replayClick() {
  requestAnimationFrame(() => {
    removeEventListener("click", remember, { capture: true });
    if (pressed?.isConnected) pressed.click();
    pressed = null;
  });
}
