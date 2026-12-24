import { animate, useMotionValue, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { settle } from "#/lib/motion.ts";

/** Two changes closer together than this belong to one movement. */
const STEP_MS = 50;

interface AutoHeightProps {
  children: ReactNode;
  className?: string;
  /** For while the contents animate their own height, so the two don't chase each other. */
  instant?: boolean;
}

/** Follows the height of what's inside it with a short spring. Can be interrupted at any point. */
export function AutoHeight({ children, className, instant = false }: AutoHeightProps) {
  const inner = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const isStill = useReducedMotion();
  const follows = useRef(false);
  useLayoutEffect(() => {
    follows.current = instant || isStill === true;
  });

  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    let first = true;
    let changed = 0;
    const observer = new ResizeObserver(() => {
      const next = element.offsetHeight;
      // One change after another means something inside is moving by itself, so it is followed
      // step by step. A spring that starts over each time would trail behind.
      const now = performance.now();
      const isMoving = now - changed < STEP_MS;
      changed = now;
      if (first || isMoving || follows.current || height.get() === "auto") {
        first = false;
        height.jump(next);
      } else if (next !== height.get()) {
        animate(height, next, settle);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [height]);

  return (
    // Clipped, not hidden: a hidden box would keep what is inside from sticking to its scroller.
    <m.div style={{ height, overflow: "clip" }} className={className}>
      <div ref={inner} className="flow-root">
        {children}
      </div>
    </m.div>
  );
}
