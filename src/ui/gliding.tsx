import { animate } from "motion/mini";
import { spring } from "motion/react";
import {
  Component,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { settle } from "#/lib/motion.ts";

import { glide } from "./glide.tsx";

type Box = RefObject<HTMLElement | null>;

const rowsOf = (box: Box) =>
  [...(box.current?.children ?? [])].filter((child) => child instanceof HTMLElement);

/** How far an element is out of its place right now. */
const offsetOf = (element: Element) =>
  element.getAnimations().length > 0
    ? new DOMMatrixReadOnly(getComputedStyle(element).transform).m42
    : 0;

const isStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const isInSight = (element: HTMLElement) => {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

const moving = new WeakMap<HTMLElement, unknown>();
const OVER = { position: "relative", zIndex: "1", background: "var(--page)" };

/**
 * Lets an element glide into its place from somewhere above or below it. What comes up passes over
 * what makes way for it, and so does what a finger just let go of.
 */
async function glideHome(element: HTMLElement, from: number, isOver = from > 0) {
  if (isStill()) {
    element.style.removeProperty("transform");
    return;
  }
  // What comes from far away enters at the edge of the screen, and what goes far away leaves there.
  const near = Math.min(Math.max(from, -innerHeight), innerHeight);
  const [start, end] = isInSight(element) ? [near, 0] : [from, from - near];
  if (isOver) Object.assign(element.style, OVER);
  const movement = animate(
    element,
    { transform: [`translateY(${start}px)`, `translateY(${end}px)`] },
    { ...settle, type: spring },
  );
  moving.set(element, movement);
  await movement;
  if (moving.get(element) !== movement) return;
  for (const property of ["transform", "position", "z-index", "background"])
    element.style.removeProperty(property);
}

type Places = Map<string | undefined, { row: HTMLElement; top: number; by: number }>;

/** How much of a screen can open at once and still be followed. */
const OPENS = 0.5;

/**
 * Lets in what is new above the others. A few rows open. Many are there from the start, under the old
 * ones, which leave through the bottom of the screen. Then it says true.
 */
function letIn(box: HTMLElement, rows: HTMLElement[], places: Places) {
  const isOld = (row: HTMLElement) => places.has(row.dataset.key);
  const last = rows.findLastIndex(isOld);
  // More of them at the end are simply there.
  const arrived = rows.slice(0, last < 0 ? rows.length : last).filter((row) => !isOld(row));
  const height = arrived.reduce((sum, { offsetHeight }) => sum + offsetHeight, 0);
  if (isStill() || height < innerHeight * OPENS) {
    for (const row of arrived) void glide(row, 0);
    return false;
  }
  for (const { row, top } of places.values()) if (!row.isConnected) void leave(box, row, top);
  return true;
}

/** For a row that isn't in the list any more. */
async function leave(box: HTMLElement, row: HTMLElement, top: number) {
  const [left, width] = [`${box.offsetLeft}px`, `${box.offsetWidth}px`];
  Object.assign(row.style, OVER, { position: "absolute", top: `${top}px`, left, width });
  row.inert = true;
  box.after(row);
  if (isInSight(row))
    await animate(
      row,
      { transform: ["translateY(0px)", `translateY(${innerHeight}px)`] },
      { ...settle, type: spring },
    );
  row.remove();
}

interface GlidingProps {
  /** What holds the rows. Each has a `data-key`. One with `data-held` follows a finger. */
  box: Box;
  /** Whether rows that are new above the others make room for themselves. */
  letsIn?: boolean;
  children: ReactNode;
}

/**
 * When rows change places, each glides there from where it was, also when it was still on its way. A
 * class, because only that can look at the page right before React changes it.
 */
export class Gliding extends Component<GlidingProps> {
  override getSnapshotBeforeUpdate() {
    return new Map(
      rowsOf(this.props.box).map((row) => [
        row.dataset.key,
        { row, top: row.offsetTop, by: offsetOf(row) },
      ]),
    );
  }

  override componentDidUpdate(_props: GlidingProps, _state: unknown, places: Places) {
    const { box, letsIn } = this.props;
    const rows = rowsOf(box);
    const areLeaving = letsIn && box.current !== null && letIn(box.current, rows, places);
    for (const row of rows) {
      const before = places.get(row.dataset.key);
      if (!before || before.top === row.offsetTop || row.dataset.held !== undefined) continue;
      const from = before.top + before.by - row.offsetTop;
      void glideHome(row, from, areLeaving || from > 0);
    }
  }

  override render() {
    return this.props.children;
  }
}

interface Hold {
  row: HTMLElement;
  /** Where the finger took it, and where the row was then. */
  fingerY: number;
  top: number;
  /** How far the finger has gone since. */
  by: number;
}

const isSame = (a: string[], b: string[]) => a.join() === b.join();

/**
 * Lets people put the first rows of a box in another order, by pulling a grip or with the arrow keys
 * on it. Put `Gliding` around the box, which moves the others out of the way.
 */
export function useSorting(box: Box, ids: string[], onSort: (ids: string[]) => void) {
  // Holds the new order until `ids` has it too.
  const [order, setOrder] = useState<string[] | null>(null);
  const [heldId, setHeldId] = useState<string | null>(null);
  const hold = useRef<Hold>(null);
  const refocus = useRef<string>(null);
  const shown = order ?? ids;
  if (order && !heldId && (isSame(order, ids) || !isSame(order.toSorted(), ids.toSorted())))
    setOrder(null);

  const orderWith = (id: string, place: number) => {
    const others = shown.filter((one) => one !== id);
    return others.toSpliced(Math.min(Math.max(place, 0), others.length), 0, id);
  };

  /** Keeps the row under the finger, wherever its place in the list is by now. */
  const follow = useEffectEvent(() => {
    if (!hold.current) return { top: 0, bottom: 0 };
    const { row, top, by } = hold.current;
    const last = rowsOf(box)[ids.length - 1] ?? row;
    const lowest = last.offsetTop + last.offsetHeight - row.offsetHeight;
    const y = Math.min(Math.max(top + by, rowsOf(box)[0]?.offsetTop ?? 0), lowest);
    row.style.transform = `translateY(${y - row.offsetTop}px)`;
    return { top: y, bottom: y + row.offsetHeight };
  });

  const onMove = useEffectEvent(({ clientY }: globalThis.PointerEvent) => {
    if (!hold.current || !heldId) return;
    hold.current.by = clientY - hold.current.fingerY;
    const { top, bottom } = follow();
    const place = shown.indexOf(heldId);
    // It changes places with another one when its edge in that direction passes the middle of it.
    const above = rowsOf(box)
      .slice(0, ids.length)
      .filter((row) => row.dataset.key !== heldId)
      .filter(
        (row, index) => row.offsetTop + row.offsetHeight / 2 < (index < place ? top : bottom),
      );
    const next = orderWith(heldId, above.length);
    if (!isSame(next, shown)) setOrder(next);
  });

  const onEnd = useEffectEvent(() => {
    if (hold.current) {
      const { row } = hold.current;
      void glideHome(row, new DOMMatrixReadOnly(row.style.transform).m42, true);
    }
    hold.current = null;
    setHeldId(null);
    if (order && !isSame(order, ids)) onSort(order);
  });

  useLayoutEffect(() => {
    follow();
    if (!refocus.current) return;
    // Moving a row in the page takes the keyboard off it.
    const row = rowsOf(box).find(({ dataset }) => dataset.key === refocus.current);
    row?.querySelector<HTMLElement>("[data-grip]")?.focus();
    refocus.current = null;
  });

  useEffect(() => {
    if (!heldId) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    addEventListener("pointermove", onMove, { signal });
    addEventListener("pointerup", onEnd, { signal });
    addEventListener("pointercancel", onEnd, { signal });
    return () => listeners.abort();
  }, [heldId]);

  return {
    order: shown,
    heldId,
    gripFor: (id: string) => ({
      "data-grip": "",
      onPointerDown: ({ currentTarget, clientY, button }: PointerEvent<HTMLElement>) => {
        const row = rowsOf(box).find((one) => one.contains(currentTarget));
        if (!row || button !== 0) return;
        hold.current = { row, fingerY: clientY, top: row.offsetTop, by: 0 };
        setHeldId(id);
      },
      onKeyDown: (event: KeyboardEvent) => {
        const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (by === undefined) return;
        event.preventDefault();
        const next = orderWith(id, shown.indexOf(id) + by);
        if (isSame(next, shown)) return;
        refocus.current = id;
        setOrder(next);
        onSort(next);
      },
    }),
  };
}
