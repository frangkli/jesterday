import { lazyRouteComponent, useMatch } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";

import homeFiles from "#/features/home/home.tsx?assets=client";
import { useMe } from "#/lib/me.ts";
import type { Me } from "#/shared/contract.ts";

import frameFiles from "./frame.tsx?assets=client";

/*
 * "/" is two pages. Whoever isn't signed in sees a few lines there, with nothing around them that
 * distracts. They would be sent all that a feed needs, so these come in files of their own.
 */

/** What is around every page but the welcome page. */
export const Frame = lazyRouteComponent(() => import("./frame.tsx"), "Frame");
export const Home = lazyRouteComponent(() => import("#/features/home/home.tsx"), "Home");

const isWelcome = ({ person }: Me, pathname: string) => !person && pathname === "/";

/** Fetches the parts of a page. It is drawn once they are there. */
export async function loadParts(me: Me, pathname: string) {
  if (isWelcome(me, pathname)) return;
  await Promise.all([Frame.preload?.(), pathname === "/" && Home.preload?.()]);
}

/** For the first HTML. The browser would only hear of these files once the others run. */
export const linksToParts = createIsomorphicFn()
  .server((me: Me, pathname: string) => {
    if (isWelcome(me, pathname)) return [];
    const files = [...frameFiles.js, ...(pathname === "/" ? homeFiles.js : [])];
    return files.map(({ href }) => ({ rel: "modulepreload", href }));
  })
  .client(() => []);

export function useIsWelcome() {
  const me = useMe();
  // Not the address, which is already the next one while this page is still there.
  const isHome = useMatch({ from: "/_app/", shouldThrow: false, select: () => true });
  return isHome === true && isWelcome(me, "/");
}
