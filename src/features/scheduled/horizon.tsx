import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { memo } from "react";

import { cn } from "#/lib/cn.ts";
import { formatWeekday, monthsFromNow, nextMonths } from "#/lib/dates.ts";
import { settle } from "#/lib/motion.ts";
import type { ScheduledItem } from "#/shared/contract.ts";
import { MAX_MONTHS, MIN_DAYS } from "#/shared/schedule.ts";
import { useClock } from "#/state/clock.ts";
import { Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

const DAY = 86_400_000;

interface HorizonProps {
  items: ScheduledItem[];
  /** The post the pointer is on, in the list or here. */
  pointed: string | null;
  onPoint: (id: string | null) => void;
  onChoose: (id: string) => void;
}

/** Everything you have going out, on one line from today to the last day you can choose. */
export function Horizon({ items, pointed, onPoint, onChoose }: HorizonProps) {
  const clock = useClock();
  const [now, end] = [clock.now.getTime(), monthsFromNow(clock, MAX_MONTHS).getTime()];
  const place = (time: number) => `${Math.min(Math.max((time - now) / (end - now), 0), 1) * 100}%`;
  return (
    <div
      aria-hidden
      data-pointed={pointed === null ? undefined : true}
      className="group/line relative mt-6 mb-5 h-10 select-none"
    >
      {/* The first week is closed, so the line is fainter there. */}
      <span className="absolute top-6 right-0 left-0 h-px bg-line" />
      <span
        className="absolute top-6 right-0 h-px bg-[var(--faint)]"
        style={{ left: place(now + MIN_DAYS * DAY) }}
      />
      {nextMonths(clock, MAX_MONTHS).map(({ start, name, isJanuary, startsQuarter }) => (
        <span
          key={name + start.getTime()}
          className="absolute top-6"
          style={{ left: place(start.getTime()) }}
        >
          <span className="absolute h-1.5 w-px bg-[var(--faint)]" />
          <span
            className={cn(
              "absolute top-2.5 left-0 text-11 whitespace-nowrap",
              isJanuary ? "font-medium text-ink-2" : "text-ink-3",
              !startsQuarter && "max-tablet:hidden",
            )}
          >
            {name}
          </span>
        </span>
      ))}
      <AnimatePresence initial={false}>
        {items.map(({ id, dueAt }) => (
          <Mark
            key={id}
            id={id}
            dueAt={dueAt}
            left={place(Date.parse(dueAt))}
            isPointed={pointed === id}
            onPoint={onPoint}
            onChoose={onChoose}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

interface MarkProps {
  id: string;
  dueAt: string;
  left: string;
  isPointed: boolean;
  onPoint: (id: string | null) => void;
  onChoose: (id: string) => void;
}

/** There can be hundreds, and a pointer that passes over them only changes two at a time. */
const Mark = memo(function Mark({ id, dueAt, left, isPointed, onPoint, onChoose }: MarkProps) {
  return (
    <Tooltip side="top" label={<Day at={dueAt} format={formatWeekday} />}>
      <button
        type="button"
        tabIndex={-1}
        onPointerEnter={() => onPoint(id)}
        onPointerLeave={() => onPoint(null)}
        onClick={() => onChoose(id)}
        className="absolute top-0 flex h-6 w-4 -translate-x-1/2 items-end justify-center"
        style={{ left }}
      >
        {/* Grows and shrinks together with the row below. */}
        <m.span
          className={cn(
            "w-0.5 rounded-full bg-ink transition-opacity duration-200 ease-out",
            !isPointed && "group-data-pointed/line:opacity-35",
          )}
          initial={{ height: 0 }}
          animate={{ height: isPointed ? 20 : 14 }}
          exit={{ height: 0 }}
          transition={settle}
        />
      </button>
    </Tooltip>
  );
});
