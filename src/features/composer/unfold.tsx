import { useIsPresent } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useState } from "react";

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
  const [isMoving, setMoving] = useState(false);
  return (
    <m.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={settle}
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={() => setMoving(false)}
      // On its way out it no longer counts.
      inert={!isPresent}
      onUpdate={onUpdate}
      // Once it is open, a focus ring and a photo in someone's hand may reach past the edge.
      className={cn("flow-root", isMoving && "overflow-y-clip", className)}
    >
      {children}
    </m.div>
  );
}
