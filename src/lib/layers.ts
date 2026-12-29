import type {
  AnyRouter,
  HistoryState,
  ParsedLocation,
  RouterHistory,
} from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";

import { forgetClick } from "./early-clicks.ts";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** How many layers are open over the page at this point in the browser's history. */
    layers?: number;
    /** The history entry of the page they lie over. */
    page?: string;
    /** What the topmost one shows in the address bar. The router only sees a change if it is here. */
    address?: string;
  }
}

/**
 * Dialogs, sheets, photos and menus are layers: each has an entry in the browser's history, so its
 * Back button closes them first and never leaves the page behind them. What is open is decided by the
 * components. This only keeps the history in step.
 */
interface Layer {
  /** Returns false when it stays, because it asks something first. */
  close: () => unknown;
  /** Shown in the address bar while it is open, and opens the same thing after a reload. */
  address: string | undefined;
}

let router: AnyRouter;
const open: Layer[] = [];
let checking = false;
/** We asked the browser to go back and it hasn't answered yet. */
let returning = false;
/** A page someone went to in that short time. */
let held: (() => void) | undefined;

const depth = () => router.history.location.state.layers ?? 0;

/** The same for a page and for everything open over it. */
export const pageKey = ({ state, href }: ParsedLocation) =>
  // oxlint-disable-next-line no-underscore-dangle -- What the router calls it.
  state.page ?? state.__TSR_key ?? href;

function write({ address }: Layer, layers: number, replace: boolean) {
  const { page, __TSR_key: key } = router.history.location.state;
  const state = (old: HistoryState) => ({ ...old, layers, page: page ?? key, address });
  void router.navigate({
    to: ".",
    search: true,
    hash: true,
    state,
    mask: address === undefined ? undefined : { to: address, state, unmaskOnReload: true },
    replace,
    resetScroll: false,
    viewTransition: false,
  });
}

/** Waits for the end of the task, because one layer often closes as another opens. */
function check() {
  if (checking) return;
  checking = true;
  queueMicrotask(() => {
    checking = false;
    if (returning) return;
    const entries = depth();
    const next = open[entries];
    if (entries > open.length) {
      returning = true;
      router.history.go(open.length - entries);
    } else if (next) {
      write(next, entries + 1, false);
      // Then the one after it. Of several in one moment, the router makes a single entry.
      if (depth() > entries) check();
    }
  });
}

/** After a reload nothing is open, so the entry we are on is a page like any other. Call it first. */
export function forgetLayers() {
  // The router's own keys stay. A masked address also keeps the page it was over, which goes too.
  const state: unknown = history.state;
  if (typeof state !== "object" || state === null || !("layers" in state)) return;
  history.replaceState(
    { ...state, layers: undefined, page: undefined, address: undefined, __tempLocation: undefined },
    "",
  );
}

/** What stays keeps its place among the others, and gets an entry again. */
const closeAbove = (layers: number) => {
  open.push(...open.splice(layers).filter((layer) => layer.close() === false));
};

export function watchLayers(watched: AnyRouter) {
  router = watched;
  const history: RouterHistory = router.history;
  const { push } = history;
  history.push = (path, state: HistoryState | undefined, options) => {
    if (returning) held = () => history.push(path, state, options);
    // Going somewhere from a layer: the page takes its place, so Back skips it.
    else if (depth() > 0 && !state?.layers) history.replace(path, state, options);
    else push(path, state, options);
  };
  history.subscribe(({ location, action }) => {
    const { layers } = location.state;
    // A new entry is for a layer that is open, and the next one can still be waiting for its own.
    if (action.type !== "PUSH" || layers === undefined) closeAbove(layers ?? 0);
    if (action.type === "PUSH" || action.type === "REPLACE") return;
    returning = false;
    const go = held;
    held = undefined;
    if (go) go();
    // Back or forward to something that is closed by now goes on to the page itself.
    else check();
  });
}

/**
 * Makes the browser's Back button close this instead of leaving the page. `onClose` returns false when
 * it stays, because it asks something first.
 */
export function useLayer(isOpen: boolean, onClose: () => unknown, address?: string) {
  const layer = useRef<Layer>(null);
  const close = useEffectEvent(onClose);
  const firstAddress = useEffectEvent(() => address);
  useEffect(() => {
    if (!isOpen) return;
    const mine: Layer = { close: () => close(), address: firstAddress() };
    layer.current = mine;
    open.push(mine);
    forgetClick();
    check();
    return () => {
      layer.current = null;
      const index = open.indexOf(mine);
      if (index < 0) return;
      open.splice(index, 1);
      check();
    };
  }, [isOpen]);

  // Another photo in the same viewer.
  useEffect(() => {
    const mine = layer.current;
    if (!mine || mine.address === address) return;
    mine.address = address;
    const index = open.indexOf(mine);
    if (depth() > index) write(mine, index + 1, true);
  }, [address]);
}
