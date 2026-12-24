import { useIsPresent } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";
import { settle } from "#/lib/motion.ts";

interface UnfoldProps {
  children: ReactNode;
  className?: string;
  /** Runs on every frame of the way. */
  onUpdate?: () => void;
}

/** Opens and closes in its own place, and what is below moves along. Goes in an AnimatePresence. */
export function Unfold({ children, className, onUpdate }: UnfoldProps) {
  const isPresent = useIsPresent();
  return (
    <m.div
      initial={{ height: 0, opacity: 0, overflowY: "clip" }}
      // A photo in someone's hand may leave its part.
      animate={{ height: "auto", opacity: 1, transitionEnd: { overflowY: "visible" } }}
      exit={{ height: 0, opacity: 0, overflowY: "clip" }}
      transition={settle}
      // On its way out it no longer counts.
      inert={!isPresent}
      onUpdate={onUpdate}
      className={cn("flow-root", className)}
    >
      {children}
    </m.div>
  );
}
