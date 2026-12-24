import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useLayoutEffect, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { settle } from "#/lib/motion.ts";

const whole = new Intl.NumberFormat("en-US");
const short = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
  roundingMode: "trunc",
});

/** "1,204", then "12.3K", cut and never rounded up. */
export const formatCount = (value: number) =>
  value < 10_000 ? whole.format(value) : short.format(value);

/** A number whose changed digits roll, up when it grows and down when it shrinks. */
export function Count({ value, className }: { value: number; className?: string }) {
  const [first] = useState(value);
  const [rolls, setRolls] = useState(false);
  if (value !== first && !rolls) setRolls(true);
  // Most numbers never change while you look at them, so they are only text until they do.
  return (
    <span className={cn("inline-flex tabular-nums", className)}>
      {rolls ? <Digits from={first} to={value} /> : formatCount(value)}
    </span>
  );
}

function Digits({ from, to }: { from: number; to: number }) {
  const [{ value, direction }, setShown] = useState({ value: from, direction: 1 });
  // Starts with the old number on screen, and leaves it before anything is painted.
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- The second render is the point.
    setShown((shown) => ({ value: to, direction: to > shown.value ? 1 : -1 }));
  }, [to]);
  const text = formatCount(value);
  return (
    <>
      <span className="sr-only">{text}</span>
      {Array.from(text, (character, index) => (
        // Counted from the right, so the ones digit stays the ones digit.
        <span key={text.length - index} aria-hidden className="relative inline-block">
          <AnimatePresence initial={false} mode="popLayout" custom={direction}>
            <m.span
              key={character}
              className="inline-block"
              custom={direction}
              variants={{
                enter: (way: number) => ({ y: `${way * 0.7}em`, opacity: 0 }),
                shown: { y: 0, opacity: 1 },
                leave: (way: number) => ({ y: `${way * -0.7}em`, opacity: 0 }),
              }}
              initial="enter"
              animate="shown"
              exit="leave"
              transition={settle}
            >
              {character}
            </m.span>
          </AnimatePresence>
        </span>
      ))}
    </>
  );
}
