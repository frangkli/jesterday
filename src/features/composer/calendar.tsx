import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  type KeyboardEvent,
  type ReactNode,
  type TouchEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatLong } from "#/lib/dates.ts";
import { addDays, clampDue, dayStatus, type DueRange, isSameDay, MONTHS } from "#/lib/days.ts";
import { quick, settle } from "#/lib/motion.ts";
import { isTouch } from "#/lib/use-media.ts";
import { addMonths } from "#/shared/schedule.ts";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "#/ui/icons.tsx";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();
const fromIndex = (index: number) => new Date(Math.floor(index / 12), index % 12, 1);

/** For a moment the month before has a cursor too, so this asks for the one that is arriving. */
function focusDay(grid: HTMLElement, month: number) {
  grid
    .querySelector<HTMLElement>(`[data-month="${month}"] [data-cursor]`)
    ?.focus({ preventScroll: true });
}

interface CalendarProps {
  value: Date;
  range: DueRange;
  onSelect: (day: Date) => void;
  onDone: () => void;
  /** Days that already have something going out. */
  busy: Date[];
}

export function Calendar({ value, range, onSelect, onDone, busy }: CalendarProps) {
  const [firstMonth, lastMonth] = [monthIndex(range.first), monthIndex(range.last)];
  const inRange = (month: number) => month >= firstMonth && month <= lastMonth;
  const clock = useClock();
  const chosen = monthIndex(value);
  const [shown, setShown] = useState({ month: chosen, direction: 1 });
  const [lastChosen, setLastChosen] = useState(chosen);
  const [choosingMonth, setChoosingMonth] = useState(false);
  const [arriving, setArriving] = useState(false);
  const touch = useRef({ x: 0, y: 0 });
  const grid = useRef<HTMLDivElement>(null);

  const show = (month: number) => {
    const next = Math.min(lastMonth, Math.max(firstMonth, month));
    setShown((from) => ({ month: next, direction: next > from.month ? 1 : -1 }));
  };

  // Follow the date when it changes from outside, such as by typing.
  if (lastChosen !== chosen) {
    setLastChosen(chosen);
    setShown({ month: chosen, direction: chosen > shown.month ? 1 : -1 });
    setChoosingMonth(false);
  }

  const month = fromIndex(shown.month);
  // The day the arrow keys start from. In another month it is the same day of that month.
  const cursor =
    shown.month === chosen ? value : clampDue(withDay(month, Math.min(value.getDate(), 28)), range);

  // Keep the keyboard on the chosen day, but only if it was already in the grid.
  useEffect(() => {
    if (grid.current?.contains(document.activeElement)) focusDay(grid.current, monthIndex(value));
  }, [value]);

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, () => Date> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
      Home: () => addDays(cursor, -cursor.getDay()),
      End: () => addDays(cursor, 6 - cursor.getDay()),
    };
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      event.stopPropagation();
      onSelect(clampDue(step(), range));
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (isSameDay(cursor, value)) onDone();
      else onSelect(cursor);
    }
  };

  // A sideways swipe turns the page. Down belongs to the sheet, which closes that way.
  const onTouchEnd = ({ changedTouches }: TouchEvent) => {
    const end = changedTouches.item(0);
    if (!end) return;
    const x = end.clientX - touch.current.x;
    const y = end.clientY - touch.current.y;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.5) show(shown.month + (x < 0 ? 1 : -1));
  };

  const year = month.getFullYear();
  const canGoBack = choosingMonth ? year > range.first.getFullYear() : shown.month > firstMonth;
  const canGoOn = choosingMonth ? year < range.last.getFullYear() : shown.month < lastMonth;
  const step = choosingMonth ? 12 : 1;

  return (
    <div>
      <div className="sticky top-0 z-1 flex h-11 items-center bg-floating pr-0.75 pl-1.5 max-tablet:h-12">
        <button
          type="button"
          onClick={() => setChoosingMonth(!choosingMonth)}
          aria-expanded={choosingMonth}
          className="press hit flex h-8 items-center gap-0.5 rounded-lg pr-1.5 pl-2 text-14 font-medium hover:bg-fill max-tablet:text-16"
        >
          <span aria-live="polite">
            {choosingMonth ? year : `${MONTHS[month.getMonth()]} ${year}`}
          </span>
          <ChevronDownIcon
            className={cn(
              "text-ink-3 transition-[rotate] duration-200 ease-out",
              choosingMonth && "rotate-180",
            )}
          />
        </button>
        <div className="ml-auto flex gap-1 max-tablet:gap-0">
          <StepButton
            label={choosingMonth ? "Previous year" : "Previous month"}
            disabled={!canGoBack}
            onClick={() => show(shown.month - step)}
          >
            <ChevronLeftIcon />
          </StepButton>
          <StepButton
            label={choosingMonth ? "Next year" : "Next month"}
            disabled={!canGoOn}
            onClick={() => show(shown.month + step)}
          >
            <ChevronRightIcon />
          </StepButton>
        </div>
      </div>

      <div className="relative h-62 overflow-hidden px-2.5 max-tablet:h-73.5">
        <AnimatePresence initial={false} mode="popLayout">
          {choosingMonth ? (
            <m.div
              key="months"
              className="grid h-full grid-cols-3 grid-rows-4 pb-2"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={quick}
            >
              {MONTHS.map((name, index) => (
                <Month
                  key={name}
                  name={name.slice(0, 3)}
                  usable={inRange(year * 12 + index)}
                  chosen={year * 12 + index === chosen}
                  onChoose={() => {
                    show(year * 12 + index);
                    setChoosingMonth(false);
                    setArriving(true);
                  }}
                />
              ))}
            </m.div>
          ) : (
            <m.div
              key="days"
              // After choosing a month, the keyboard moves on to its days.
              onAnimationStart={() => {
                if (!arriving) return;
                setArriving(false);
                if (!isTouch() && grid.current) focusDay(grid.current, shown.month);
              }}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={quick}
            >
              <div className="grid grid-cols-7 text-center text-13 text-ink-3">
                {WEEKDAYS.map((letter, index) => (
                  <abbr
                    key={WEEKDAY_NAMES[index]}
                    title={WEEKDAY_NAMES[index]}
                    className="flex h-7 items-center justify-center no-underline"
                  >
                    {letter}
                  </abbr>
                ))}
              </div>
              <div
                ref={grid}
                role="group"
                aria-label="Day"
                onKeyDown={onKeyDown}
                onTouchStart={({ touches }) => {
                  const start = touches.item(0);
                  if (start) touch.current = { x: start.clientX, y: start.clientY };
                }}
                onTouchEnd={onTouchEnd}
                data-base-ui-swipe-ignore="x"
                className="relative touch-pan-y"
              >
                <AnimatePresence initial={false} mode="popLayout">
                  <m.div
                    key={shown.month}
                    data-month={shown.month}
                    className="grid grid-cols-7"
                    // Half there from the start, or the grid would blink with every month.
                    initial={{ x: shown.direction * 28, opacity: 0.5 }}
                    animate={{ x: 0, opacity: 1 }}
                    // The last month is gone at once. Its numbers on top of these would be a blur.
                    exit={{ opacity: 0, transition: { duration: 0 } }}
                    transition={{ x: settle, opacity: quick }}
                  >
                    {weeks(month).map((day) => (
                      <Day
                        key={day.getTime()}
                        day={day}
                        name={formatLong(day, clock)}
                        usable={dayStatus(day, range) === "ok"}
                        today={isSameDay(day, clock.now)}
                        outside={day.getMonth() !== month.getMonth()}
                        chosen={isSameDay(day, value)}
                        cursor={isSameDay(day, cursor)}
                        busy={busy.some((other) => isSameDay(other, day))}
                        onSelect={onSelect}
                      />
                    ))}
                  </m.div>
                </AnimatePresence>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function withDay(month: Date, day: number) {
  return new Date(month.getFullYear(), month.getMonth(), day);
}

/** Six weeks, always, so the calendar never changes height. */
function weeks(month: Date) {
  const start = addDays(month, -month.getDay());
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

interface MonthProps {
  name: string;
  usable: boolean;
  chosen: boolean;
  onChoose: () => void;
}

const Month = ({ name, usable, chosen, onChoose }: MonthProps) => (
  <button
    type="button"
    disabled={!usable}
    aria-pressed={chosen}
    onClick={onChoose}
    className="group/month flex items-center justify-center text-14 outline-none disabled:text-faint max-tablet:text-16"
  >
    <span
      className={cn(
        "press flex h-8 w-14 items-center justify-center rounded-lg outline-offset-2 outline-focus group-focus-visible/month:outline-2 group-active/month:scale-95 max-tablet:h-10 max-tablet:w-18",
        chosen
          ? "bg-solid font-medium text-on-solid -outline-offset-4! outline-on-solid!"
          : "group-enabled/month:group-hover/month:bg-fill",
      )}
    >
      {name}
    </span>
  </button>
);

interface DayProps {
  day: Date;
  name: string;
  usable: boolean;
  today: boolean;
  outside: boolean;
  chosen: boolean;
  /** The one day in the month that Tab stops at. */
  cursor: boolean;
  busy: boolean;
  onSelect: (day: Date) => void;
}

function Day({ day, name, usable, today, outside, chosen, cursor, busy, onSelect }: DayProps) {
  return (
    <button
      type="button"
      disabled={!usable}
      data-cursor={cursor || undefined}
      aria-pressed={chosen}
      aria-label={`${name}${busy ? ", you already have a post going out" : ""}`}
      tabIndex={cursor ? 0 : -1}
      onClick={() => onSelect(day)}
      className="group/day relative flex h-9 items-center justify-center text-14 tabular-nums outline-none max-tablet:h-11 max-tablet:text-16"
    >
      <span
        className={cn(
          "press flex size-8 items-center justify-center rounded-lg max-tablet:size-10",
          "outline-offset-2 outline-focus group-focus-visible/day:outline-2 group-active/day:scale-95",
          // On the solid square the ring goes inside, so it isn't a square around a square.
          chosen && "bg-solid font-medium text-on-solid -outline-offset-4! outline-on-solid!",
          !chosen && usable && "group-hover/day:bg-fill",
          !chosen && usable && (outside ? "text-ink-3" : "text-ink"),
          !chosen && !usable && "text-faint",
          today && "shadow-[inset_0_0_0_1px_var(--ring-strong)]",
        )}
      >
        {day.getDate()}
      </span>
      {busy && (
        <span
          className={cn(
            "absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full max-tablet:bottom-1.5",
            chosen ? "bg-on-solid/70" : "bg-ink-3",
          )}
        />
      )}
    </button>
  );
}

interface StepButtonProps {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}

function StepButton({ label, disabled, onClick, children }: StepButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      // Still takes the keyboard at the last month, or typing from here would go nowhere.
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className={cn(
        "press hit flex size-7 items-center justify-center rounded-lg max-tablet:size-11",
        disabled ? "text-faint" : "text-ink-2 hover:bg-fill hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
