import { animate } from "motion/mini";
import { spring } from "motion/react";
import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { settle } from "#/lib/motion.ts";

type Box = RefObject<HTMLElement | null>;

const rowsOf = (box: Box) =>
  [...(box.current?.children ?? [])].filter((child) => child instanceof HTMLElement);

/** How far an element is out of its place right now. */
const offsetOf = (element: Element) =>
  new DOMMatrixReadOnly(getComputedStyle(element).transform).m42;

/** Lets an element glide into its place from somewhere above or below it. */
function glideHome(element: HTMLElement, from: number) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  void animate(
    element,
    { transform: [`translateY(${from}px)`, "translateY(0px)"] },
    { ...settle, type: spring },
  );
}

/**
 * When the children of a box change places, each glides there from where it was, also when it was
 * still on its way. They need a `data-key`. One with `data-held` follows a finger and is left alone.
 */
export function useGliding(box: Box, order: string) {
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    for (const row of rowsOf(box)) {
      const { key, held } = row.dataset;
      if (key === undefined) continue;
      now.set(key, row.offsetTop);
      const before = places.current.get(key);
      if (before !== undefined && before !== row.offsetTop && held === undefined)
        glideHome(row, before + offsetOf(row) - row.offsetTop);
    }
    places.current = now;
  }, [box, order]);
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
 * on it. The box also needs `useGliding`, which moves the others out of the way.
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
    if (!hold.current) return 0;
    const { row, top, by } = hold.current;
    const last = rowsOf(box)[ids.length - 1] ?? row;
    const lowest = last.offsetTop + last.offsetHeight - row.offsetHeight;
    const y = Math.min(Math.max(top + by, rowsOf(box)[0]?.offsetTop ?? 0), lowest);
    row.style.transform = `translateY(${y - row.offsetTop}px)`;
    return y + row.offsetHeight / 2;
  });

  const onMove = useEffectEvent(({ clientY }: globalThis.PointerEvent) => {
    if (!hold.current || !heldId) return;
    hold.current.by = clientY - hold.current.fingerY;
    const middle = follow();
    const above = rowsOf(box)
      .slice(0, ids.length)
      .filter((row) => row.dataset.key !== heldId)
      .filter((row) => row.offsetTop + row.offsetHeight / 2 < middle);
    const next = orderWith(heldId, above.length);
    if (!isSame(next, shown)) setOrder(next);
  });

  const onEnd = useEffectEvent(() => {
    const row = hold.current?.row;
    hold.current = null;
    setHeldId(null);
    if (row) {
      const from = offsetOf(row);
      row.style.removeProperty("transform");
      glideHome(row, from);
    }
    if (order && !isSame(order, ids)) onSort(order);
  });

  useLayoutEffect(() => {
    follow();
    if (!refocus.current) return;
    // Moving a row in the page takes the keyboard off it.
    const row = rowsOf(box).find(({ dataset }) => dataset.key === refocus.current);
    row?.querySelector<HTMLElement>("[data-grip]")?.focus();
    refocus.current = null;
  }, [box, order]);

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
