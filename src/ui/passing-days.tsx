import type { CSSProperties } from "react";

import { cn } from "#/lib/cn.ts";

/**
 * A date that runs through the days on its way to the last one, like a counter that is wound on.
 * It is all in the HTML and moved by the stylesheet, so it plays without waiting for a script, and
 * where nothing should move it simply is the last day.
 */
export function PassingDays({
  days,
  delay = 0,
  className,
}: {
  days: string[];
  /** In milliseconds. */
  delay?: number;
  className?: string;
}) {
  const last = days.at(-1);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React has no type for these.
  const style = { "--delay": `${delay}ms`, "--steps": days.length - 1 } as CSSProperties;
  return (
    <span className={cn("passing-days", className)} style={style}>
      <span aria-hidden>
        {days.slice(0, -1).map((day, index) => (
          // They never change places.
          // oxlint-disable-next-line react/no-array-index-key
          <span key={index} className="passing-day">
            {day}
          </span>
        ))}
      </span>
      <span className="passing-day">{last}</span>
    </span>
  );
}
