import type { BrowserClerk } from "@clerk/tanstack-react-start/types";
import type { AnyRouter } from "@tanstack/react-router";

import { pageKey } from "#/state/layers.ts";

import { tabStorage } from "./storage.ts";

declare global {
  interface Window {
    /** Clerk's own code, on pages that need it. See src/features/account/clerk.tsx. */
    Clerk?: BrowserClerk;
  }
}

/* Who is signed in changes everything on a page. So when someone comes or goes, it starts over. */

/** Tells the other tabs of this browser that someone came or went. */
const tabs = typeof window === "undefined" ? undefined : new BroadcastChannel("session");
let isLeaving = false;

/**
 * Does what it takes to sign in or out, then loads `next` for whoever is signed in from there on.
 * It takes the place of the page we are on, so Back skips it. `left` when nobody is signed in then.
 */
export async function startOver(
  next: string,
  change?: () => Promise<unknown>,
  what: "changed" | "left" = "changed",
) {
  isLeaving = true;
  try {
    await change?.();
  } catch (error) {
    isLeaving = false;
    throw error;
  }
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- That is for windows.
  tabs?.postMessage(what);
  location.replace(next);
}

/** Someone came or went elsewhere: shows the same address as it is for them. */
export function reloadForSession() {
  if (!isLeaving) location.reload();
}

export function followOtherTabs() {
  const follow = ({ data }: MessageEvent) => {
    // Whoever comes next should not find what someone was about to answer.
    if (data === "left") tabStorage.clear();
    reloadForSession();
  };
  tabs?.addEventListener("message", follow);
  return () => tabs?.removeEventListener("message", follow);
}

/**
 * Clerk's cookie is good for a minute, and a tab that slept has an old one. This is a fresh one, or
 * null while Clerk is still loading: then the page is new, and so is its cookie.
 */
export async function sessionToken() {
  return (await window.Clerk?.session?.getToken()) ?? null;
}

const PLACE = "came-from";

/** Remembers where someone was when an action led them to the sign-in page. */
export function rememberPlace(router: AnyRouter) {
  router.subscribe("onBeforeLoad", ({ fromLocation, toLocation }) => {
    if (fromLocation && fromLocation.pathname !== "/sign-in" && toLocation.pathname === "/sign-in")
      tabStorage.write(
        PLACE,
        JSON.stringify({ href: fromLocation.href, key: pageKey(fromLocation) }),
      );
  });
}

/**
 * Back on that page after signing in, perhaps by way of X: names this entry in the history like the
 * one they left, so the router scrolls to where they were. Call it before the router reads it.
 */
export function returnToPlace() {
  const place = tabStorage.read(PLACE);
  if (!place || history.state) return;
  const { href, key }: { href: string; key: string } = JSON.parse(place);
  if (href !== location.pathname + location.search) return;
  tabStorage.remove(PLACE);
  history.replaceState({ key, __TSR_key: key, __TSR_index: 0 }, "");
}
