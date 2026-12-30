import type { BrowserClerk } from "@clerk/tanstack-react-start/types";
import type { AnyRouter } from "@tanstack/react-router";
import * as z from "zod/mini";

import { continueAs, pageKey } from "./history.ts";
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
const LeftPage = z.object({ href: z.string(), key: z.string(), top: z.number() });

/** Remembers where someone was when an action led them to the sign-in page. */
export function rememberPlace(router: AnyRouter) {
  router.subscribe("onBeforeLoad", ({ fromLocation, toLocation }) => {
    if (fromLocation && fromLocation.pathname !== "/sign-in" && toLocation.pathname === "/sign-in")
      tabStorage.write(
        PLACE,
        JSON.stringify({ href: fromLocation.href, key: pageKey(fromLocation), top: scrollY }),
      );
  });
}

/**
 * Back on that page after signing in, perhaps by way of X: it goes on as the one they left, so they
 * are where they were in it.
 */
export function returnToPlace() {
  const left = tabStorage.readAs(LeftPage, PLACE);
  if (history.state || left?.href !== location.pathname + location.search) return;
  tabStorage.remove(PLACE);
  continueAs(left.key);
  holdPlace(left.top);
}

/** By this long after a page has loaded, all that came with it is drawn. */
const SETTLED_MS = 1000;

/**
 * The router scrolls once, as soon as the page is alive. Until its posts have come the page can be too
 * short for that, and its height goes on changing. Whoever does something meanwhile stays where they are.
 */
function holdPlace(top: number) {
  const held = new AbortController();
  const { signal } = held;
  const letGo = () => held.abort();
  const observer = new ResizeObserver(() => scrollTo({ top, behavior: "instant" }));
  observer.observe(document.documentElement);
  signal.addEventListener("abort", () => observer.disconnect());
  for (const act of ["wheel", "touchmove", "pointerdown", "keydown"])
    addEventListener(act, letGo, { passive: true, signal });
  const letGoSoon = () => setTimeout(letGo, SETTLED_MS);
  if (document.readyState === "complete") letGoSoon();
  else addEventListener("load", letGoSoon, { signal });
}
