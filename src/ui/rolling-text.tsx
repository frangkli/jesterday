import {
  animate,
  AnimatePresence,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, type Ref, useLayoutEffect, useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { settle } from "#/lib/motion.ts";

/** How long the old words take to fade. */
const LEAVE_S = 0.09;

interface RollingProps {
  /** Changes when the words do. */
  name: string;
  /** The side that never moves, so what stands there doesn't either. */
  hold?: "right" | "center";
  children: ReactNode;
}

/**
 * Words that roll over to the next ones when they change. Their box glides to its new width, and no
 * letter is ever cut off.
 */
export function Rolling({ name, hold = "right", children }: RollingProps) {
  const shown = useRef<HTMLSpanElement>(null);
  const last = useRef({ name, width: 0 });
  const width = useMotionValue<number | "auto">("auto");
  const isStill = useReducedMotion();

  useLayoutEffect(() => {
    const next = { name, width: shown.current?.offsetWidth ?? 0 };
    const before = last.current;
    last.current = next;
    if (before.name === name || isStill) return;
    if (width.get() === "auto") width.set(before.width);
    // When it gets narrower, it waits for the longer words to be gone, so they never lie on top of
    // what stands before them.
    const moving = animate(width, next.width, {
      ...settle,
      delay: next.width < before.width ? LEAVE_S : 0,
    });
    void moving.then(() => width.set("auto"));
    return () => moving.stop();
  }, [name, width, isStill]);

  return (
    <m.span
      style={{ width }}
      // Old and new share one cell.
      className={cn(
        "grid grid-cols-[100%] overflow-y-clip *:col-start-1 *:row-start-1",
        hold === "right" ? "justify-items-end" : "justify-items-center",
      )}
    >
      <AnimatePresence initial={false}>
        <Words key={name} ref={shown}>
          {children}
        </Words>
      </AnimatePresence>
    </m.span>
  );
}

const Words = (props: { ref: Ref<HTMLSpanElement>; children: ReactNode }) => (
  <m.span
    // The old ones are only there to be seen.
    inert={!useIsPresent()}
    className="w-max"
    initial={{ y: "80%", opacity: 0 }}
    animate={{ y: 0, opacity: 1 }}
    exit={{ y: "-80%", opacity: 0, transition: { y: settle, opacity: { duration: LEAVE_S } } }}
    transition={{ y: settle, opacity: { duration: 0.14, delay: 0.04 } }}
    {...props}
  />
);

export const RollingText = ({ children: text }: { children: string }) => (
  <Rolling name={text}>
    <span className="whitespace-nowrap">{text}</span>
  </Rolling>
);
