import { type CSSProperties, memo, type PointerEvent, useState } from "react";

import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDay, formatWeekday, monthFromNow, monthsFromNow, nextMonths } from "#/lib/dates.ts";
import { MAX_MONTHS, MIN_DAYS } from "#/shared/schedule.ts";
import { Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

const DAY = 86_400_000;
/** How far from a mark the pointer may be, in pixels. */
const REACH = 8;
/** Of the line. Less, and the name of a month would touch the one before it. */
const ROOM = 0.056;

export interface Mark {
  id: string;
  dueAt: string;
  /** On its way out, together with its row. */
  isLeaving: boolean;
}

interface HorizonProps {
  marks: Mark[];
  /** The post the pointer is on, in the list or here. */
  pointed?: string | null;
  onPoint?: (id: string | null) => void;
  onChoose?: (id: string) => void;
}

/**
 * Everything you have going out, on one line from today to the last day you can choose. As in the
 * distance, what is further away stands closer together: most posts go out within weeks, and would
 * otherwise all stand at its beginning.
 */
export function Horizon({ marks, pointed = null, onPoint, onChoose }: HorizonProps) {
  const clock = useClock();
  const [now, end] = [clock.now.getTime(), monthsFromNow(clock, MAX_MONTHS).getTime()];
  const placeOf = (time: number) => Math.sqrt(Math.min(Math.max((time - now) / (end - now), 0), 1));
  const at = (time: number) => ({ left: `${placeOf(time) * 100}%` });
  const chosen = marks.find(({ id }) => id === pointed);
  const months = nextMonths(clock, MAX_MONTHS);
  const places = months.map(({ start }) => placeOf(start.getTime()));
  // Those that go out on the same day are stacked.
  const days = marks.map(({ dueAt }) => formatDay(new Date(dueAt), clock));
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
    if (nearest !== pointed) onPoint?.(nearest);
  };

  return (
    <div
      aria-hidden
      data-pointed={chosen && true}
      onPointerMove={onPointerMove}
      onPointerLeave={() => onPoint?.(null)}
      className="group/line relative mt-6 mb-5 h-10 select-none"
    >
      {/* The first week is closed, so the line is fainter there. */}
      <span className="absolute top-6 right-0 left-0 h-px bg-line" />
      <span className="absolute top-6 right-0 h-px bg-faint" style={at(now + MIN_DAYS * DAY)} />
      <span className="absolute top-6 left-0 h-1.5 w-px bg-faint" />
      <span className="absolute top-8.5 left-0 text-11 text-ink-3">Today</span>
      {months.map(({ start, name, isJanuary, startsQuarter }, index) => (
        <span key={start.getTime()} className="absolute top-6" style={at(start.getTime())}>
          <span className="absolute h-1.5 w-px bg-faint" />
          <span
            className={cn(
              "absolute top-2.5 left-0 text-11 whitespace-nowrap",
              isJanuary ? "font-medium text-ink-2" : "text-ink-3",
              // Where they stand close, only every third has a name. The first one makes way for today.
              places[index]! < 2 * ROOM && "hidden",
              !startsQuarter && "max-tablet:hidden",
              !isJanuary && "max-[17.5rem]:hidden",
              !startsQuarter && places[index]! - (places[index - 1] ?? 0) < ROOM && "hidden",
            )}
          >
            {name}
          </span>
        </span>
      ))}
      {marks.map(({ id, dueAt, isLeaving }, index) => (
        <Line
          key={id}
          left={at(Date.parse(dueAt)).left}
          level={index - days.indexOf(days[index]!)}
          isAlone={days[index - 1] !== days[index] && days[index + 1] !== days[index]}
          isPointed={id === pointed}
          isLeaving={isLeaving}
          grows={!first.has(id)}
        />
      ))}
      {marks.length === 0 && <IfToday at={monthFromNow(clock)} style={at(+monthFromNow(clock))} />}
      {chosen && (
        <Tooltip key={pointed} side="top" label={<Day at={chosen.dueAt} format={formatWeekday} />}>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Go to it"
            onClick={() => onChoose?.(chosen.id)}
            className="absolute top-0 h-6 w-4 -translate-x-1/2"
            style={at(Date.parse(chosen.dueAt))}
          />
        </Tooltip>
      )}
    </div>
  );
}

/** Where a post would stand, for someone who has none. */
const IfToday = ({ at, style }: { at: Date; style: CSSProperties }) => (
  <span
    className="absolute bottom-4 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-faint"
    style={style}
  >
    <span className="absolute bottom-0 left-3 text-13/4 whitespace-nowrap text-ink-3">
      <Day at={at.toISOString()} />, if you write something today
    </span>
  </span>
);

interface LineProps {
  left: string;
  /** How many of the same day are below it. */
  level: number;
  isAlone: boolean;
  isPointed: boolean;
  isLeaving: boolean;
  grows: boolean;
}

/** More would reach the line above. */
const MOST = 5;

/** Grows and shrinks together with the row below. */
const Line = memo(function Line({ left, level, isAlone, isPointed, isLeaving, grows }: LineProps) {
  const height = isAlone ? (isPointed ? "h-5" : "h-3.5") : "h-1.75";
  return (
    <span
      className={cn(
        "absolute bottom-4 w-0.5 rounded-full bg-ink transition-[height,opacity] duration-320 ease-out",
        isLeaving ? "h-0" : height,
        !isPointed && "group-data-pointed/line:opacity-35",
        grows && "starting:h-0",
      )}
      style={{ left, translate: `-50% ${Math.min(level, MOST - 1) * -9}px` }}
    />
  );
});
