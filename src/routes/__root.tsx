import type { QueryClient } from "@tanstack/react-query";
import {
  CatchBoundary,
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  redirect,
  ScriptOnce,
  Scripts,
  useHydrated,
} from "@tanstack/react-router";
import { LazyMotion, MotionConfig } from "motion/react";
import { lazy, type ReactNode, Suspense, useEffect } from "react";

import { LightboxProvider } from "#/features/feed/lightbox.tsx";
import { useLiveUpdates } from "#/lib/live.ts";
import { meQuery } from "#/lib/me.ts";
import { keepClicksSteady } from "#/lib/steady-clicks.ts";
import { TabTitle } from "#/shell/tab-title.tsx";
import { FirstClock, readClock } from "#/state/clock.ts";
import { ComposeProvider } from "#/state/compose.tsx";
import { readTheme, START_SCRIPT, themeColor, themeInHtml, useDeviceTheme } from "#/state/theme.ts";

import font from "../assets/fonts/hanken-grotesk.woff2?url";

import styles from "../styles.css?url";

const loadMotion = async () => (await import("#/lib/motion-features.ts")).default;
const Overlays = lazy(() => import("#/shell/overlays.tsx"));

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async ({ context: { queryClient }, location: { pathname } }) => {
    const me = await queryClient.ensureQueryData(meQuery);
    // Someone who just signed in has no profile yet, and there is nothing to do without one.
    if (me.setup && pathname !== "/start") throw redirect({ to: "/start" });
    return { me };
  },
  loader: () => readClock(),
  staleTime: Number.POSITIVE_INFINITY,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: "jesterday" },
      { name: "description", content: "Everything you post goes out a month from now." },
    ],
    links: [
      { rel: "preload", href: font, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: styles },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/icon-180.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: Document,
  component: Root,
});

/** Around every page, also one that failed. */
function Document({ children }: { children: ReactNode }) {
  const theme = readTheme();
  return (
    // The script below may change these before the page is alive.
    <html lang="en" data-theme={themeInHtml(theme)} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={themeColor(theme)} suppressHydrationWarning />
        <ScriptOnce>{START_SCRIPT}</ScriptOnce>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const Nothing = () => null;

function Root() {
  const clock = Route.useLoaderData();
  const isAlive = useHydrated();
  useDeviceTheme();
  useLiveUpdates();
  useEffect(keepClicksSteady, []);
  return (
    <FirstClock value={clock}>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={loadMotion} strict>
          <ComposeProvider>
            <LightboxProvider>
              <div className="isolate">
                <Outlet />
              </div>
              <TabTitle />
              {isAlive && (
                // The page can be read without them, so they never take it down.
                <CatchBoundary getResetKey={() => "overlays"} errorComponent={Nothing}>
                  <Suspense>
                    <Overlays />
                  </Suspense>
                </CatchBoundary>
              )}
            </LightboxProvider>
          </ComposeProvider>
        </LazyMotion>
      </MotionConfig>
    </FirstClock>
  );
}
