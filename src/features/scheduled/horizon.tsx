import { memo, type PointerEvent, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { formatWeekday, monthsFromNow, nextMonths } from "#/lib/dates.ts";
import { MAX_MONTHS, MIN_DAYS } from "#/shared/schedule.ts";
import { useClock } from "#/state/clock.ts";
import { Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

const DAY = 86_400_000;
/** How far from a mark the pointer may be, in pixels. */
const REACH = 8;

export interface Mark {
  id: string;
  dueAt: string;
  /** On its way out, together with its row. */
  isLeaving: boolean;
}

interface HorizonProps {
  marks: Mark[];
  /** The post the pointer is on, in the list or here. */
  pointed: string | null;
  onPoint: (id: string | null) => void;
  onChoose: (id: string) => void;
}

/** Everything you have going out, on one line from today to the last day you can choose. */
export function Horizon({ marks, pointed, onPoint, onChoose }: HorizonProps) {
  const clock = useClock();
  const [now, end] = [clock.now.getTime(), monthsFromNow(clock, MAX_MONTHS).getTime()];
  const placeOf = (time: number) => Math.min(Math.max((time - now) / (end - now), 0), 1);
  const at = (time: number) => ({ left: `${placeOf(time) * 100}%` });
  const chosen = marks.find(({ id }) => id === pointed);
  // The ones that were there from the start don't grow.
  const [first] = useState(() => new Set(marks.map(({ id }) => id)));

  // One listener for all of them, because there can be hundreds.
  const onPointerMove = ({ clientX, currentTarget }: PointerEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    let nearest: string | null = null;
    let distance = REACH;
    for (const { id, dueAt } of marks) {
      const away = Math.abs(left + placeOf(Date.parse(dueAt)) * width - clientX);
      if (away < distance) [nearest, distance] = [id, away];
    }
    if (nearest !== pointed) onPoint(nearest);
  };

  return (
    <div
      aria-hidden
      data-pointed={chosen && true}
      onPointerMove={onPointerMove}
      onPointerLeave={() => onPoint(null)}
      className="group/line relative mt-6 mb-5 h-10 select-none"
    >
      {/* The first week is closed, so the line is fainter there. */}
      <span className="absolute top-6 right-0 left-0 h-px bg-line" />
      <span className="absolute top-6 right-0 h-px bg-faint" style={at(now + MIN_DAYS * DAY)} />
      {nextMonths(clock, MAX_MONTHS).map(({ start, name, isJanuary, startsQuarter }) => (
        <span key={start.getTime()} className="absolute top-6" style={at(start.getTime())}>
          <span className="absolute h-1.5 w-px bg-faint" />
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
      {marks.map(({ id, dueAt, isLeaving }) => (
        <Line
          key={id}
          left={at(Date.parse(dueAt)).left}
          size={isLeaving ? "none" : id === pointed ? "tall" : "plain"}
          grows={!first.has(id)}
        />
      ))}
      {chosen && (
        <Tooltip key={pointed} side="top" label={<Day at={chosen.dueAt} format={formatWeekday} />}>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Go to it"
            onClick={() => onChoose(chosen.id)}
            className="absolute top-0 h-6 w-4 -translate-x-1/2"
            style={at(Date.parse(chosen.dueAt))}
          />
        </Tooltip>
      )}
    </div>
  );
}

const heights = {
  none: "h-0",
  plain: "h-3.5 group-data-pointed/line:opacity-35",
  tall: "h-5",
};

interface LineProps {
  left: string;
  size: keyof typeof heights;
  grows: boolean;
}

/** Grows and shrinks together with the row below. */
const Line = memo(function Line({ left, size, grows }: LineProps) {
  return (
    <span
      className={cn(
        "absolute bottom-4 w-0.5 -translate-x-1/2 rounded-full bg-ink transition-[height,opacity] duration-320 ease-out",
        heights[size],
        grows && "starting:h-0",
      )}
      style={{ left }}
    />
  );
});
