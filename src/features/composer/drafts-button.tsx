import { useQuery } from "@tanstack/react-query";
import * as m from "motion/react-m";

import { quick } from "#/lib/motion.ts";
import { draftsQuery } from "#/lib/queries.ts";
import { Button } from "#/ui/button.tsx";

import { draftsAlone } from "./open-drafts.ts";

/** For someone who hasn't started yet and has something they could go on with. */
export function DraftsButton() {
  const { data: drafts = [] } = useQuery(draftsQuery);
  if (drafts.length === 0) return null;
  return (
    <m.span
      className="-mr-1.5 flex"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={quick}
    >
      <Button
        variant="quiet"
        size={32}
        className="px-2.5"
        onClick={() => draftsAlone.openWithPayload(true)}
      >
        Drafts
      </Button>
    </m.span>
  );
}
