import { CSPProvider } from "@base-ui/react/csp-provider";
import type { QueryClient } from "@tanstack/react-query";
import {
  CatchBoundary,
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  type ParsedLocation,
  redirect,
  ScriptOnce,
  Scripts,
  useHydrated,
  useRouter,
} from "@tanstack/react-router";
import { LazyMotion, MotionConfig } from "motion/react";
import { lazy, type ReactNode, Suspense, useEffect } from "react";

import { LightboxProvider } from "#/features/feed/lightbox.tsx";
import { FirstClock, readClock } from "#/lib/clock.ts";
import { REMEMBER_CLICK, replayClick } from "#/lib/early-clicks.ts";
import { meQuery, useMe } from "#/lib/me.ts";
import { followOtherTabs } from "#/lib/session.ts";
import { SITE, shareTags } from "#/lib/share.ts";
import { keepClicksSteady } from "#/lib/steady-clicks.ts";
import { TabTitle } from "#/shell/tab-title.tsx";
import { ComposeProvider } from "#/state/compose.tsx";
import { readTheme, START_SCRIPT, themeColor, themeInHtml, useDeviceTheme } from "#/state/theme.ts";

import font from "../assets/fonts/hanken-grotesk.woff2?url";

import styles from "../styles.css?url";

const loadMotion = async () => (await import("#/lib/motion-features.ts")).default;
const KeepSession = lazy(() => import("#/features/account/clerk.tsx"));
const Overlays = lazy(() => import("#/shell/overlays.tsx"));
const MemberOverlays = lazy(() => import("#/shell/member-overlays.tsx"));

/** Where someone was going, before signing in and setting up got in between. Not said for home. */
function wantedOf({ pathname, href, searchStr }: ParsedLocation) {
  const wanted = pathname === "/sign-in" ? new URLSearchParams(searchStr).get("next") : href;
  return wanted === null || wanted === "/" ? undefined : wanted;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async ({ context: { queryClient }, location }) => {
    const me = await queryClient.ensureQueryData(meQuery);
    // Someone who just signed in has no profile yet, and there is nothing to do without one.
    if (me.setup && location.pathname !== "/start")
      throw redirect({ to: "/start", search: { next: wantedOf(location) } });
    return { me };
  },
  loader: () => readClock(),
  staleTime: Number.POSITIVE_INFINITY,
  // What was on someone's pages must not come back from the browser's memory once they signed out.
  headers: ({ match }) =>
    match.context.me.person ? { "cache-control": "private, no-store" } : undefined,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: SITE.title },
      ...shareTags(SITE),
    ],
    links: [
      { rel: "preload", href: font, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: styles },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml", sizes: "any" },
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
        <ScriptOnce>{REMEMBER_CLICK}</ScriptOnce>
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

/** Stands beside what the page waits for, so it is there when all of that is. */
function WhenOpenable() {
  useEffect(replayClick, []);
  return null;
}

/** Once the page is alive. It can be read without any of this, so none of it may take it down. */
function Openable() {
  const isAlive = useHydrated();
  const { person, setup, features } = useMe();
  if (!isAlive) return null;
  return (
    <CatchBoundary getResetKey={() => "overlays"} errorComponent={Nothing}>
      <Suspense>
        <Overlays />
        {person && <MemberOverlays />}
        {features.signIn && (person || setup) && <KeepSession />}
        <WhenOpenable />
      </Suspense>
    </CatchBoundary>
  );
}

function Root() {
  const clock = Route.useLoaderData();
  const { nonce } = useRouter().options.ssr ?? {};
  useDeviceTheme();
  useEffect(followOtherTabs, []);
  useEffect(keepClicksSteady, []);
  // Nothing here may change as the page comes alive, or all of it has to in one go.
  return (
    <CSPProvider nonce={nonce}>
      <FirstClock value={clock}>
        <MotionConfig reducedMotion="user">
          <LazyMotion features={loadMotion} strict>
            <ComposeProvider>
              <LightboxProvider>
                <div className="isolate">
                  <Outlet />
                </div>
                <TabTitle />
                <Openable />
              </LightboxProvider>
            </ComposeProvider>
          </LazyMotion>
        </MotionConfig>
      </FirstClock>
    </CSPProvider>
  );
}
