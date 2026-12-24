import { animate, AnimatePresence, useMotionValue, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useLayoutEffect, useRef } from "react";

import { settle } from "#/lib/motion.ts";

/** How long the old words take to fade. */
const LEAVE_S = 0.09;

/**
 * Words that roll over to the next ones when they change. Their box glides to its new width and
 * is held on the right, so what stands on that side never moves and no letter is ever cut off.
 */
export function RollingText({ children: text }: { children: string }) {
  const shown = useRef<HTMLSpanElement>(null);
  const last = useRef({ text, width: 0 });
  const width = useMotionValue<number | "auto">("auto");
  const isStill = useReducedMotion();

  useLayoutEffect(() => {
    const next = { text, width: shown.current?.offsetWidth ?? 0 };
    const before = last.current;
    last.current = next;
    if (before.text === text || isStill) return;
    if (width.get() === "auto") width.set(before.width);
    // When it gets narrower, it waits for the longer words to be gone, so they never lie on top of
    // what stands before them.
    const moving = animate(width, next.width, {
      ...settle,
      delay: next.width < before.width ? LEAVE_S : 0,
    });
    void moving.then(() => width.set("auto"));
    return () => moving.stop();
  }, [text, width, isStill]);

  return (
    <m.span
      style={{ width }}
      // Old and new share one cell, against its right edge.
      className="grid grid-cols-[100%] justify-items-end overflow-y-clip *:col-start-1 *:row-start-1"
    >
      <AnimatePresence initial={false}>
        <m.span
          key={text}
          ref={shown}
          className="whitespace-nowrap"
          initial={{ y: "80%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{
            y: "-80%",
            opacity: 0,
            transition: { y: settle, opacity: { duration: LEAVE_S } },
          }}
          transition={{ y: settle, opacity: { duration: 0.14, delay: 0.04 } }}
        >
          {text}
        </m.span>
      </AnimatePresence>
    </m.span>
  );
}
