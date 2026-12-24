import { animate } from "motion/mini";
import { spring } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { settle } from "#/lib/motion.ts";

const moving = new WeakMap<HTMLElement, { cancel: () => void }>();

/**
 * Takes a box from one height to the height of what is in it now, while that fades in. Can start
 * again from wherever it is.
 */
export async function glide(box: HTMLElement, from: number) {
  moving.get(box)?.cancel();
  const to = box.offsetHeight;
  const opacity = { duration: 0.2 };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    animate(box, { opacity: [0, 1] }, opacity);
    return;
  }
  box.style.overflowY = "clip";
  const movement = animate(
    box,
    { height: [`${from}px`, `${to}px`], opacity: [0, 1] },
    { ...settle, type: spring, opacity },
  );
  moving.set(box, movement);
  await movement;
  if (moving.get(box) !== movement) return;
  for (const property of ["height", "overflow-y", "opacity"]) box.style.removeProperty(property);
}

interface GlideProps<Value extends { kind: string }> {
  value: Value;
  children: (value: Value) => ReactNode;
}

/** When what is in it becomes something else, the page below follows along instead of jumping. */
export function Glide<Value extends { kind: string }>({ value, children }: GlideProps<Value>) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(value);
  const from = useRef<number>(null);
  if (shown !== value && shown.kind === value.kind) setShown(value);

  useLayoutEffect(() => {
    if (!box.current) return;
    if (shown.kind !== value.kind) {
      // Measured while the old one is still there.
      from.current = box.current.offsetHeight;
      // oxlint-disable-next-line react/set-state-in-effect -- The second render is the point.
      setShown(value);
    } else if (from.current !== null) {
      void glide(box.current, from.current);
      from.current = null;
    }
  }, [value, shown]);

  return <div ref={box}>{children(shown)}</div>;
}
