import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useState } from "react";

import { quick, slide } from "#/lib/motion.ts";

const FAR = 32;

interface StepsProps {
  /** How many steps came before it. */
  step: number;
  children: ReactNode;
}

/** One step after another in the same place. The next comes in from the right, an earlier one from the left. */
export function Steps({ step, children }: StepsProps) {
  const [shown, setShown] = useState({ step, way: 1 });
  if (shown.step !== step) setShown({ step, way: step > shown.step ? 1 : -1 });
  return (
    <AnimatePresence initial={false} mode="popLayout" custom={shown.way}>
      <m.div
        key={step}
        custom={shown.way}
        variants={{
          enter: (way: number) => ({ x: way * FAR, opacity: 0 }),
          // The words of one are all but gone when those of the other come up in the same place.
          shown: { x: 0, opacity: 1, transition: { x: slide, opacity: { ...quick, delay: 0.07 } } },
          leave: (way: number) => ({
            x: way * -FAR,
            opacity: 0,
            transition: { x: slide, opacity: { ...quick, duration: 0.08 } },
          }),
        }}
        initial="enter"
        animate="shown"
        exit="leave"
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}
