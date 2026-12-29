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
  close: () => void;
  /** Shown in the address bar while it is open, and opens the same thing after a reload. */
  address: string | undefined;
}

let router: AnyRouter;
const open: Layer[] = [];
let checking = false;
/** We asked the browser to go back and it hasn't answered yet. */
let returning = false;
/** A page someone went to in that short time. */
let heldStep: Step | undefined;

const layersInHistory = () => router.history.location.state.layers ?? 0;

function writeEntry({ address }: Layer, layers: number, replace: boolean) {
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
function matchHistory() {
  if (checking) return;
  checking = true;
  queueMicrotask(() => {
    checking = false;
    if (returning) return;
    const entries = layersInHistory();
    if (entries > open.length) {
      returning = true;
      router.history.go(open.length - entries);
      return;
    }
    for (const layer of open.slice(entries)) writeEntry(layer, open.indexOf(layer) + 1, false);
  });
}

const closeAbove = (layers: number) => {
  for (const layer of open.splice(layers)) layer.close();
};

export function watchLayers(watched: AnyRouter) {
  router = watched;
  const history: RouterHistory = router.history;
  history.subscribe(({ location, action }) => {
    closeAbove(location.state.layers ?? 0);
    if (action.type === "PUSH" || action.type === "REPLACE") return;
    returning = false;
    const step = heldStep;
    heldStep = undefined;
    if (step) history.push(step.path, step.state, step.options);
    // Back or forward to something that is closed by now goes on to the page itself.
    else matchHistory();
  });
}

/** Going somewhere from a layer: the page takes its place, so Back skips it. */
export function fromLayer(step: Step): Step | undefined {
  if (step.replaces) return step;
  if (returning) heldStep = step;
  else return { ...step, replaces: layersInHistory() > 0 && !step.state?.layers };
}

/** Makes the browser's Back button close this instead of leaving the page. */
export function useLayer(isOpen: boolean, onClose: () => void, address?: string) {
  const layer = useRef<Layer>(null);
  const close = useEffectEvent(onClose);
  const firstAddress = useEffectEvent(() => address);
  useEffect(() => {
    if (!isOpen) return;
    const mine: Layer = { close: () => close(), address: firstAddress() };
    layer.current = mine;
    open.push(mine);
    forgetClick();
    matchHistory();
    return () => {
      layer.current = null;
      const index = open.indexOf(mine);
      if (index < 0) return;
      open.splice(index, 1);
      matchHistory();
    };
  }, [isOpen]);

  // Another photo in the same viewer.
  useEffect(() => {
    const mine = layer.current;
    if (!mine || mine.address === address) return;
    mine.address = address;
    const index = open.indexOf(mine);
    if (layersInHistory() > index) writeEntry(mine, index + 1, true);
  }, [address]);
}
