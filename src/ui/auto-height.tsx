import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef } from "react";

import { settle } from "#/lib/motion.ts";

/** Two changes closer together than this belong to one movement. */
const STEP_MS = 50;

interface AutoHeightProps {
  children: ReactNode;
  className?: string;
}

/** Follows the height of what's inside it with a short spring. Can be interrupted at any point. */
export function AutoHeight({ children, className }: AutoHeightProps) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  /** How much taller the box is than what's inside it. Always on its way to 0. */
  const extra = useMotionValue(0);
  const isStill = useReducedMotion();

  useLayoutEffect(() => {
    const [box, contents] = [outer.current, inner.current];
    if (!box || !contents) return;
    let height = 0;
    let changed: number | undefined;
    // Written right here. As a motion value it would be on screen a frame later than what's inside.
    const fit = () => {
      box.style.height = `${Math.round(height + extra.get())}px`;
      // Clipped, not hidden: a hidden box would keep what is inside from sticking to its scroller. And
      // only on the way, or it would cut off focus rings and a photo in someone's hand.
      box.style.overflowY = extra.get() === 0 ? "visible" : "clip";
    };
    const observer = new ResizeObserver(([entry]) => {
      const before = height;
      height = entry?.contentRect.height ?? 0;
      // One change after another means something inside is moving by itself, and the box goes along.
      // What changes all at once is left to the spring, also in the middle of such a movement.
      const now = performance.now();
      const isMoving = changed === undefined || now - changed < STEP_MS;
      changed = now;
      if (!isMoving && !isStill) {
        const velocity = extra.getVelocity();
        extra.jump(extra.get() + before - height);
        animate(extra, 0, { ...settle, velocity });
      }
      fit();
    });
    observer.observe(contents);
    const unsubscribe = extra.on("change", fit);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [extra, isStill]);

  return (
    <div ref={outer} className={className}>
      <div ref={inner} className="flow-root">
        {children}
      </div>
    </div>
  );
}
