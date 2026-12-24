import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import { quick } from "#/lib/motion.ts";
import { PhotoIcon } from "#/ui/icons.tsx";

/** Covers the box that files are held over. */
export const DropHint = ({ show }: { show: boolean }) => (
  <AnimatePresence>
    {show && (
      <m.div
        className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-[inherit] bg-floating/92 text-14 font-medium shadow-[inset_0_0_0_1.5px_var(--field-focus)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={quick}
      >
        <PhotoIcon className="text-ink-2" />
        Drop to add
      </m.div>
    )}
  </AnimatePresence>
);
