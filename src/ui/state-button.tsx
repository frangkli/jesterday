import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useState } from "react";

import { cn } from "#/lib/cn.ts";
import { settle } from "#/lib/motion.ts";

import { Button } from "./button.tsx";

interface StateButtonProps {
  /** Whether it holds now. Without it there is only something to start, such as "Follow". */
  isOn: boolean;
  /** "Follow", then "Following", and "Unfollow" once you come back to it. */
  start: string;
  now: string;
  stop: string;
  /** Whom or what, for a screen reader. */
  about: string;
  onPress: () => void;
}

/** Starts something and stops it again. Keeps one width in every state, so nothing around it moves. */
export function StateButton({ isOn, start, now, stop, about, onPress }: StateButtonProps) {
  // Right after a press it only says how things are. It offers to stop when you come back to it.
  const [pressed, setPressed] = useState(false);
  const offersStop = isOn && !pressed;
  return (
    <Button
      size={32}
      variant={isOn ? "soft" : "outline"}
      // With the word that shows, for whoever presses it by saying that.
      aria-label={isOn ? `${now}. ${stop} ${about}` : `${start} ${about}`}
      onClick={() => {
        setPressed(true);
        onPress();
      }}
      onPointerLeave={() => setPressed(false)}
      onBlur={() => setPressed(false)}
      className={cn(
        "group/state w-[5.25rem]",
        offersStop &&
          "hover:bg-liked-fill! hover:text-liked! focus-visible:bg-liked-fill focus-visible:text-liked",
      )}
    >
      {/* The old word and the new one share a cell while they change places. */}
      <span className="grid justify-items-center *:col-start-1 *:row-start-1">
        <AnimatePresence initial={false}>
          <m.span
            key={isOn ? now : start}
            initial={{ opacity: 0, y: "80%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "-80%", transition: { y: settle, opacity: { duration: 0.09 } } }}
            transition={{ y: settle, opacity: { duration: 0.14, delay: 0.04 } }}
          >
            {offersStop ? (
              <>
                <span className="group-hover/state:hidden group-focus-visible/state:hidden">
                  {now}
                </span>
                <span className="hidden group-hover/state:inline group-focus-visible/state:inline">
                  {stop}
                </span>
              </>
            ) : isOn ? (
              now
            ) : (
              start
            )}
          </m.span>
        </AnimatePresence>
      </span>
    </Button>
  );
}
