import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

import { settle } from "#/lib/motion.ts";

/** Room around the edges for shadows and focus rings, except on the side that is moving. */
const MOVING = "inset(-8px -8px -8px 0px)";
const OPEN = "inset(-8px)";

/**
 * Opens and closes sideways. What is inside holds still against its right edge while the left
 * edge passes over it, so it never lies on top of its neighbour.
 */
export function Reveal({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <m.span
          className="flex shrink-0 justify-end whitespace-pre"
          initial={{ width: 0, opacity: 0, clipPath: MOVING }}
          animate={{
            width: "auto",
            opacity: 1,
            clipPath: OPEN,
            transition: {
              width: settle,
              opacity: { duration: 0.14, delay: 0.06 },
              clipPath: { duration: 0, delay: 0.32 },
            },
          }}
          exit={{
            width: 0,
            opacity: 0,
            clipPath: MOVING,
            transition: {
              width: settle,
              opacity: { duration: 0.07 },
              clipPath: { duration: 0 },
            },
          }}
        >
          {children}
        </m.span>
      )}
    </AnimatePresence>
  );
}
