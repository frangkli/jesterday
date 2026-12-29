import type { Transition } from "motion/react";

/** One set of timings for everything that moves in JavaScript. The curves for CSS are in styles.css. */
export const quick: Transition = { duration: 0.14, ease: [0.25, 0.46, 0.45, 0.94] };
export const settle: Transition = { type: "spring", duration: 0.32, bounce: 0 };
export const slide: Transition = { type: "spring", duration: 0.34, bounce: 0.04 };
export const photoSpring: Transition = { type: "spring", duration: 0.38, bounce: 0.06 };

/** For a `m.div` that opens in its own place and closes again, in an AnimatePresence. */
export const unfolding = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: settle,
} as const;

/** For moving the page itself. */
export const scrollBehavior = (): ScrollBehavior =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
