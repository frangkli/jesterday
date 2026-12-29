import { CSPProvider } from "@base-ui/react/csp-provider";
import type { QueryClient } from "@tanstack/react-query";
import {
  Asset,
  CatchBoundary,
  createRootRouteWithContext,
  Outlet,
  type ParsedLocation,
  redirect,
  ScriptOnce,
  Scripts,
  useHydrated,
  useRouter,
  useTags,
} from "@tanstack/react-router";
import { LazyMotion, MotionConfig } from "motion/react";
import {
  type ComponentType,
  type ReactNode,
  startTransition,
  Suspense,
  useEffect,
  useState,
} from "react";

import { LightboxProvider } from "#/features/feed/lightbox.tsx";
import { FirstClock, readClock } from "#/lib/clock.ts";
import { REMEMBER_CLICK, replayClick } from "#/lib/early-clicks.ts";
import { meQuery, useMe } from "#/lib/me.ts";
import { followOtherTabs } from "#/lib/session.ts";
import { SITE, shareTags } from "#/lib/share.ts";
import { keepClicksSteady } from "#/lib/steady-clicks.ts";
import { useIsWelcome } from "#/shell/parts.ts";
import { TabTitle } from "#/shell/tab-title.tsx";
import { ComposeProvider } from "#/state/compose.tsx";
import { readTheme, START_SCRIPT, themeColor, themeInHtml, useDeviceTheme } from "#/state/theme.ts";
import { SHOW_BELOW } from "#/ui/picture.tsx";

import font from "../assets/fonts/hanken-grotesk.woff2?url";

import styles from "../styles.css?url";

/** A file that didn't come is asked for again. Without it much would be dead for the whole visit. */
async function insist<File>(fetch: () => Promise<File>, pause = 1_000): Promise<File> {
  // Without a connection it can also come back empty, see fetch-pages.ts.
  const file = await fetch().catch(() => undefined);
  if (file) return file;
  await new Promise((resolve) => {
    setTimeout(resolve, pause);
  });
  return insist(fetch, Math.min(pause * 2, 30_000));
}

let startMoving = () => {};
/** Settles once there is something that moves. */
const moving = new Promise<void>((resolve) => {
  startMoving = resolve;
});
const loadMotion = async () => {
  await moving;
  return (await insist(() => import("#/lib/motion-features.ts"))).default;
};
const loadSession = () => import("#/features/account/clerk.tsx");
const loadOverlays = () => import("#/shell/overlays.tsx");
const loadMemberOverlays = () => import("#/shell/member-overlays.tsx");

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
    match.context.me?.person ? { "cache-control": "private, no-store" } : undefined,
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

/**
 * What HeadContent does, but that asks for the scripts at the lowest priority, so on a slow connection
 * a page full of photos could be read long before it could be used. What is needed to read comes first.
 */
function Head() {
  const { nonce } = useRouter().options.ssr ?? {};
  const tags = useTags();
  const isScript = ({ attrs }: (typeof tags)[number]) => attrs?.rel === "modulepreload";
  // The parts of a page need some of the files that it starts with, see parts.ts.
  const scripts = new Set(tags.filter(isScript).map(({ attrs }) => String(attrs?.href)));
  return (
    <>
      {tags
        .filter((tag) => !isScript(tag))
        .map((tag) => (
          <Asset key={JSON.stringify(tag)} {...tag} nonce={nonce} />
        ))}
      {[...scripts].map((href) => (
        <link key={href} rel="modulepreload" href={href} nonce={nonce} />
      ))}
    </>
  );
}

/** Around every page, also one that failed. */
function Document({ children }: { children: ReactNode }) {
  const theme = readTheme();
  useEffect(replayClick, []);
  return (
    // The script below may change these before the page is alive.
    <html lang="en" data-theme={themeInHtml(theme)} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={themeColor(theme)} suppressHydrationWarning />
        <ScriptOnce>{START_SCRIPT}</ScriptOnce>
        <ScriptOnce>{REMEMBER_CLICK}</ScriptOnce>
        <ScriptOnce>{SHOW_BELOW}</ScriptOnce>
        <Head />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const Nothing = () => null;

function WhenOpenable() {
  useEffect(replayClick, []);
  return null;
}

/**
 * The page can be read without it. When it is late or fails, everything else goes on. Only drawn once
 * its file is there: each time a Suspense starts to wait, React lets the rest of the page wait as well.
 */
function Part({ load }: { load: () => Promise<{ default: ComponentType }> }) {
  const [Contents, setContents] = useState<ComponentType>();
  useEffect(() => {
    void insist(load).then((file) => startTransition(() => setContents(() => file.default)));
  }, [load]);
  if (!Contents) return null;
  return (
    <CatchBoundary getResetKey={() => "part"} errorComponent={Nothing}>
      <Suspense>
        <Contents />
        <WhenOpenable />
      </Suspense>
    </CatchBoundary>
  );
}

/** What comes once the page is alive. The welcome page has nothing that opens or moves. */
function Later() {
  const isAlive = useHydrated();
  const isWelcome = useIsWelcome();
  return isAlive && !isWelcome && <Rest />;
}

function Rest() {
  const { person, setup, features } = useMe();
  useEffect(startMoving, []);
  return (
    <>
      <Part load={loadOverlays} />
      {person && <Part load={loadMemberOverlays} />}
      {features.signIn && (person || setup) && <Part load={loadSession} />}
    </>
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
                <Later />
              </LightboxProvider>
            </ComposeProvider>
          </LazyMotion>
        </MotionConfig>
      </FirstClock>
    </CSPProvider>
  );
}
