import type { AnyRouter, HistoryState, RouterHistory } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";

import { forgetClick } from "./early-clicks.ts";
import { pageKey, type Step } from "./history.ts";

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
let held: Step | undefined;

const depth = () => router.history.location.state.layers ?? 0;

function write({ address }: Layer, layers: number, replace: boolean) {
  const page = pageKey(router.history.location);
  const state = (old: HistoryState) => ({ ...old, layers, page, address });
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

/** What stays keeps its place among the others, and gets an entry again. */
const closeAbove = (layers: number) => {
  open.push(...open.splice(layers).filter((layer) => layer.close() === false));
};

export function watchLayers(watched: AnyRouter) {
  router = watched;
  const history: RouterHistory = router.history;
  history.subscribe(({ location, action }) => {
    const { layers } = location.state;
    // A new entry is for a layer that is open, and the next one can still be waiting for its own.
    if (action.type !== "PUSH" || layers === undefined) closeAbove(layers ?? 0);
    if (action.type === "PUSH" || action.type === "REPLACE") return;
    returning = false;
    const step = held;
    held = undefined;
    if (step) history.push(step.path, step.state, step.options);
    // Back or forward to something that is closed by now goes on to the page itself.
    else check();
  });
}

/** Going somewhere from a layer: the page takes its place, so Back skips it. */
export function fromLayer(step: Step): Step | undefined {
  if (step.replaces) return step;
  if (returning) held = step;
  else return { ...step, replaces: depth() > 0 && !step.state?.layers };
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
