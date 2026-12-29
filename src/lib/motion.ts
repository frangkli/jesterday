import type { Transition } from "motion/react";

/** One set of timings for everything that moves in JavaScript. The curves for CSS are in styles.css. */
export const quick: Transition = { duration: 0.14, ease: [0.25, 0.46, 0.45, 0.94] };
export const settle: Transition = { type: "spring", duration: 0.32, bounce: 0 };
export const slide: Transition = { type: "spring", duration: 0.34, bounce: 0.04 };
export const pop: Transition = { type: "spring", duration: 0.38, bounce: 0.42 };
export const photoSpring: Transition = { type: "spring", duration: 0.38, bounce: 0.06 };

/** For moving the page itself. */
export const scrollBehavior = (): ScrollBehavior =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
