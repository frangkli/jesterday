import { useEffect, useSyncExternalStore } from "react";

import { readCookie, writeCookie } from "#/lib/cookies.ts";

export type Theme = "light" | "dark" | "system";

const COLORS = { light: "#ffffff", dark: "#111112" } as const;

export function readTheme(): Theme {
  const theme = readCookie("theme");
  return theme === "light" || theme === "dark" ? theme : "system";
}

/** For the first HTML. Someone who follows their device gets a guess, which the script below corrects. */
export const themeInHtml = (theme: Theme) => (theme === "dark" ? "dark" : "light");
export const themeColor = (theme: Theme) => COLORS[themeInHtml(theme)];

/**
 * Runs while the head is being read, so nothing is ever drawn in the wrong colours. It also tells
 * the server the time zone, for the next page it writes.
 */
export const START_SCRIPT = `(()=>{
const theme=/(?:^|; )theme=(light|dark)/.exec(document.cookie)?.[1]??(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
document.documentElement.dataset.theme=theme;
document.querySelector("meta[name=theme-color]").content=${JSON.stringify(COLORS)}[theme];
document.cookie="time-zone="+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)+"; path=/; max-age=31536000; samesite=lax";
})()`;

const listeners = new Set<() => void>();

function apply() {
  const choice = readTheme();
  const device = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const theme = choice === "system" ? device : choice;
  const root = document.documentElement;
  // Nothing should fade while the whole page changes colour.
  const freeze = document.createElement("style");
  freeze.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.append(freeze);
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLORS[theme]);
  // Two frames, so the new colours are painted before fades come back.
  requestAnimationFrame(() => requestAnimationFrame(() => freeze.remove()));
}

export function setTheme(theme: Theme) {
  writeCookie("theme", theme);
  apply();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What was chosen, which can be to follow the device. */
export const useTheme = () => useSyncExternalStore(subscribe, readTheme, readTheme);

/** Follows the device while the page is open. Mount once. */
export function useDeviceTheme() {
  useEffect(() => {
    const device = matchMedia("(prefers-color-scheme: dark)");
    device.addEventListener("change", apply);
    return () => device.removeEventListener("change", apply);
  }, []);
}
