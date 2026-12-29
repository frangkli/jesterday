import { Outlet } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { useLightbox } from "#/features/feed/lightbox.tsx";
import { useTellWentOut } from "#/features/notifications/went-out.ts";
import { useOwnAddress } from "#/features/people/own-address.ts";
import { useLiveUpdates } from "#/lib/live.ts";
import { IsOutOfSight } from "#/ui/picture.tsx";

import { Aside } from "./aside.tsx";
import { Nav } from "./nav.tsx";
import { PhoneBar } from "./phone-bar.tsx";
import { useShortcuts } from "./shortcuts.tsx";

/** After the pages, which are fetched ahead of time as well. See fetch-pages.ts. */
const LATER_MS = 3_000;

/** In the quiet after the page, so the first photo opens at once, also without a connection. */
function usePhotosLater() {
  const prepare = useEffectEvent(useLightbox().prepare);
  useEffect(() => {
    const timer = setTimeout(() => prepare(), LATER_MS);
    return () => clearTimeout(timer);
  }, []);
}

/** What goes on by itself, whichever page is open. */
function Live() {
  useLiveUpdates();
  useTellWentOut();
  useOwnAddress();
  usePhotosLater();
  return null;
}

/** What is around a page: where you can go on the left, what is next on the right. */
export function Frame() {
  useShortcuts();
  return (
    <>
      <Live />
      {/* First, like the navigation on a wide screen: nobody reaches the end of a feed. */}
      <PhoneBar />
      <div className="group/page page-grid min-h-dvh">
        <Nav />
        <main className="min-w-0 pb-24 outline-none max-tablet:pb-32">
          <Outlet />
        </main>
        <IsOutOfSight value>
          <Aside />
        </IsOutOfSight>
      </div>
    </>
  );
}
