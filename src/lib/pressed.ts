import type { AnyRouter } from "@tanstack/react-router";

/**
 * A page can take a moment to come, and a finger has nothing to show for a tap until then. So the
 * link or the row that was pressed is marked with `data-pressed` until the page is there. Only once
 * something opens, which it doesn't when a finger scrolls. How that looks is in styles.css.
 */
export function watchPresses(router: AnyRouter) {
  let pressed: Element | null = null;
  addEventListener(
    "click",
    ({ target }) => {
      pressed?.removeAttribute("data-pressed");
      pressed =
        target instanceof Element ? target.closest("a, button, [data-row], [data-key]") : null;
    },
    { capture: true },
  );
  router.subscribe("onBeforeLoad", () => pressed?.setAttribute("data-pressed", ""));
  router.subscribe("onResolved", () => {
    pressed?.removeAttribute("data-pressed");
    pressed = null;
  });
}
