import type { AnyRouter, ParsedLocation } from "@tanstack/react-router";

type Move = { fromLocation?: ParsedLocation; toLocation: ParsedLocation };

/** The post on either end of a move between a list and that post's page. */
const postOf = ({ fromLocation, toLocation }: Move) =>
  [toLocation, fromLocation]
    .map((location) => /^\/post\/(.+)/.exec(location?.pathname ?? "")?.[1])
    .find(Boolean);

/** Gives one card the name that lets the browser move it between the two pages. */
function nameCard(postId: string | undefined) {
  for (const card of document.querySelectorAll<HTMLElement>("[data-post]"))
    card.style.viewTransitionName = card.dataset.post === postId ? "post" : "";
}

let swiped = false;

/** For the router's defaultViewTransition. `false` means no animation. */
export function transitionTypes(move: Move) {
  const postId = postOf(move);
  const skip = swiped || !postId || matchMedia("(prefers-reduced-motion: reduce)").matches;
  swiped = false;
  if (skip) return false;
  nameCard(postId);
  return ["post"];
}

export function watchTransitions(router: AnyRouter) {
  if (typeof window === "undefined") return;
  // A swipe back is already animated by the browser. The router does not check this itself.
  const onPop = (event: PopStateEvent) => {
    swiped = event.hasUAVisualTransition;
  };
  window.addEventListener("popstate", onPop, { capture: true });
  router.subscribe("onRendered", (move) => nameCard(postOf(move)));
}
