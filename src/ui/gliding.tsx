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

type Box = RefObject<Element | null>;

const rowsOf = (box: Box) =>
  [...(box.current?.children ?? [])].filter((child) => child instanceof HTMLElement);

/** How far an element is out of its place right now. */
const offsetOf = (element: Element) =>
  element.getAnimations().length > 0
    ? new DOMMatrixReadOnly(getComputedStyle(element).transform).m42
    : 0;

const moving = new WeakMap<HTMLElement, unknown>();
const OVER = { position: "relative", zIndex: "1", background: "var(--page)" };

/**
 * Lets an element glide into its place from somewhere above or below it. What comes up passes over
 * what makes way for it, and so does what a finger just let go of.
 */
async function glideHome(element: HTMLElement, from: number, isOver = from > 0) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    element.style.removeProperty("transform");
    return;
  }
  if (isOver) Object.assign(element.style, OVER);
  // Something that comes from far away enters at the edge of the screen.
  const start = Math.min(Math.max(from, -innerHeight), innerHeight);
  const movement = animate(
    element,
    { transform: [`translateY(${start}px)`, "translateY(0px)"] },
    { ...settle, type: spring },
  );
  moving.set(element, movement);
  await movement;
  if (moving.get(element) !== movement) return;
  for (const property of ["transform", "position", "z-index", "background"])
    element.style.removeProperty(property);
}

interface GlidingProps {
  /** What holds the rows. Each has a `data-key`. One with `data-held` follows a finger. */
  box: Box;
  children: ReactNode;
}

type Places = Map<string | undefined, { top: number; by: number }>;

/**
 * When rows change places, each glides there from where it was, also when it was still on its way. A
 * class, because only that can look at the page right before React changes it.
 */
export class Gliding extends Component<GlidingProps> {
  override getSnapshotBeforeUpdate() {
    return new Map(
      rowsOf(this.props.box).map((row) => [
        row.dataset.key,
        { top: row.offsetTop, by: offsetOf(row) },
      ]),
    );
  }

  override componentDidUpdate(_props: GlidingProps, _state: unknown, places: Places) {
    for (const row of rowsOf(this.props.box)) {
      const before = places.get(row.dataset.key);
      if (!before || before.top === row.offsetTop || row.dataset.held !== undefined) continue;
      void glideHome(row, before.top + before.by - row.offsetTop);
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
