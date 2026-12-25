import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import { settle } from "#/lib/motion.ts";
import { useNotify, usePendingPerson } from "#/lib/people.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { IconButton } from "#/ui/button.tsx";
import { BellIcon } from "#/ui/icons.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

/** For people you follow: a post can go out on any day, and nobody wants to miss a rare one. */
export function BellButton({ person }: { person: PersonCard }) {
  const shown = usePendingPerson(person);
  const { name, relation } = shown;
  const notify = useNotify();
  const isOn = relation?.notified ?? false;
  return (
    <AnimatePresence initial={false}>
      {relation?.following && (
        <m.span
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 8 }}
          transition={settle}
        >
          <Tooltip label={isOn ? "You’ll hear when they post" : "Tell me when they post"}>
            <IconButton
              label={`Tell me when ${name} posts`}
              aria-pressed={isOn}
              onClick={() => notify(shown)}
              className={isOn ? "text-ink!" : undefined}
            >
              <BellIcon filled={isOn} className="size-4.5" strokeWidth={1.65} />
            </IconButton>
          </Tooltip>
        </m.span>
      )}
    </AnimatePresence>
  );
}
