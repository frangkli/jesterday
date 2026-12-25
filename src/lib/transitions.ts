import type { AnyRouter, ParsedLocation } from "@tanstack/react-router";

import { pageKey } from "#/state/layers.ts";

interface Move {
  fromLocation?: ParsedLocation;
  toLocation: ParsedLocation;
}

/** The post on either end of a move between a list and that post's page. */
const postOf = ({ fromLocation, toLocation }: Move) =>
  [toLocation, fromLocation]
    .map((location) => /^\/[^/]+\/post\/([^/]+)$/.exec(location?.pathname ?? "")?.[1])
    .find(Boolean);

/** Opening a dialog or a photo, or another order of the replies, is still the same page. */
const isSamePage = ({ fromLocation, toLocation }: Move) =>
  fromLocation !== undefined &&
  (pageKey(fromLocation) === pageKey(toLocation) || fromLocation.pathname === toLocation.pathname);

const cards = () => document.querySelectorAll<HTMLElement>("[data-post]");

const isOnScreen = (card: HTMLElement) => {
  const { top, bottom } = card.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

/**
 * Gives one card, and the parts of it that are on both pages, the names that let the browser move
 * them from one to the other. A list can hold the same post twice, as itself and as a repost, so it
 * is the one that was pressed.
 */
function nameCard(postId: string | undefined) {
  const same = [...cards()].filter((card) => card.dataset.post === postId && isOnScreen(card));
  const chosen = same.find((card) => card.contains(document.activeElement)) ?? same[0];
  for (const card of cards()) {
    const nameOf = (name: string) => (card === chosen ? name : "");
    card.style.viewTransitionName = nameOf("post");
    for (const part of card.querySelectorAll<HTMLElement>("[data-travels]"))
      part.style.viewTransitionName = nameOf(`post-${part.dataset.travels}`);
  }
}

/** Between the welcome page and signing in, where what someone wrote goes along. */
function isWithLine({ fromLocation, toLocation }: Move) {
  const ends = new Set([fromLocation?.pathname, toLocation.pathname]);
  return ends.has("/") && ends.has("/sign-in");
}

let swiped = false;

/** For the router's defaultViewTransition. `false` means no animation. */
export function transitionTypes(move: Move) {
  const postId = postOf(move);
  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const skip = swiped || isSamePage(move) || isStill;
  swiped = false;
  if (skip) return false;
  if (isWithLine(move)) return ["line"];
  if (!postId) return false;
  nameCard(postId);
  return ["post"];
}

export function watchTransitions(router: AnyRouter) {
  // A swipe back is already animated by the browser. The router does not check this itself.
  const onPop = (event: PopStateEvent) => {
    swiped = event.hasUAVisualTransition;
  };
  addEventListener("popstate", onPop, { capture: true });
  // After the page has scrolled back to where it was, which another listener does first. Not on the
  // first page: React may still be going over what the server wrote.
  router.subscribe("onRendered", (move) => {
    if (!isSamePage(move)) nameCard(postOf(move));
  });
}
