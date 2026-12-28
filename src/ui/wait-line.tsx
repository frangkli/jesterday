import type { CSSProperties, ReactNode } from "react";

import { cn } from "#/lib/cn.ts";

interface WaitLineProps {
  /** How much of the wait is over, from 0 to 1. That part of the line is dark. */
  over: number;
  /** Draws itself from left to right as it appears. */
  draws?: boolean;
  /** How long the wait is. Stands in the middle of the line. */
  children: ReactNode;
  className?: string;
}

/**
 * The wait, drawn: a line from the day something is written to the day people read it. The mark at
 * its end is the same as on the page of what is scheduled, where every waiting post has one.
 */
export function WaitLine({ over, draws = false, children, className }: WaitLineProps) {
  return (
    <span
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React has no type for these.
      style={{ "--over": over } as CSSProperties}
      className={cn("wait-line flex h-3.5 items-center", draws && "wait-line-draws", className)}
    >
      <span className="h-2 w-px shrink-0 bg-ink" />
      <span className="wait-line-track" />
      <span className="shrink-0 px-2.5 max-narrow:px-1.5">{children}</span>
      <span className="wait-line-track" />
      <span className="wait-line-mark h-3.5 w-0.5 shrink-0 rounded-full bg-ink" />
    </span>
  );
}
