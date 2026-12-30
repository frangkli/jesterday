/* oxlint-disable eslint/no-underscore-dangle -- What the router calls them. */
import type {
  AnyRouter,
  HistoryState,
  ParsedLocation,
  RouterHistory,
} from "@tanstack/react-router";

/*
 * The one place that leans on how the router works inside: on the names it writes into the entries of
 * the browser's history, on its two methods that make them, and on when it notes the place on a page.
 * When Back, scrolling or dialogs go wrong after an update of the router, look here first.
 */

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** How many layers are open over the page at this point, see layers.ts. */
    layers?: number;
    /** The entry of the page they lie over, or of an earlier visit to the same page. */
    page?: string;
    /** What the topmost one shows in the address bar. The router only sees a change if it is here. */
    address?: string;
  }
}

/** The same for a page and for everything open over it. */
export const pageKey = ({ state, href }: Pick<ParsedLocation, "state" | "href">) =>
  state.page ?? state.__TSR_key ?? href;

let router: AnyRouter | undefined;
export const watchPlaces = (watched: AnyRouter) => void (router = watched);

/**
 * What the router keeps the place on a page under. While the next page is on its way something short
 * stands in for it, and leaving that again must not count as the place on the page before.
 */
export const placeKey = (location: ParsedLocation): string =>
  router?.state.matches.some(({ status }) => status === "pending") ? "" : pageKey(location);

/** After a reload nothing is open, so the entry we are on is a page like any other. */
export function forgetLayers() {
  // The router's own keys stay. A masked address also keeps the page it was over, which goes too.
  const state: unknown = history.state;
  if (typeof state !== "object" || state === null || !("layers" in state)) return;
  history.replaceState(
    { ...state, layers: undefined, page: undefined, address: undefined, __tempLocation: undefined },
    "",
  );
}

/** Names the entry we are on like another one, so the router scrolls to where that one was. */
export function continueAs(key: string) {
  history.replaceState({ key, __TSR_key: key, __TSR_index: 0 }, "");
}

/** Going somewhere, before the browser hears of it. */
export interface Step {
  path: string;
  state: HistoryState | undefined;
  options: Parameters<RouterHistory["push"]>[2];
  /** Takes the place of the entry we are on, so Back skips that one. */
  replaces: boolean;
}

/** Asks `change` about every step. Without an answer nobody goes anywhere. */
export function changeSteps(history: RouterHistory, change: (step: Step) => Step | undefined) {
  const { push, replace } = history;
  const go = (wanted: Step) => {
    const step = change(wanted);
    if (step) (step.replaces ? replace : push)(step.path, step.state, step.options);
  };
  history.push = (path, state, options) => go({ path, state, options, replaces: false });
  history.replace = (path, state, options) => go({ path, state, options, replaces: true });
}
