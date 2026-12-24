import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { cn } from "#/lib/cn.ts";
import {
  type Clock,
  formatDayShort,
  formatShortTime,
  formatTime,
  formatWeekday,
  formatWhen,
} from "#/lib/dates.ts";
import { clampDue, dueRange, dueStatus, isSameDay, withTime } from "#/lib/days.ts";
import { slide } from "#/lib/motion.ts";
import { nearestTo, parseTime, suggestDates } from "#/lib/parse-date.ts";
import { scheduledQuery } from "#/lib/queries.ts";
import { isTouch } from "#/lib/use-media.ts";
import { addMonths, soonestDue } from "#/shared/schedule.ts";
import { useClock } from "#/state/clock.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { Button } from "#/ui/button.tsx";
import {
  CheckIcon,
  ChevronRightIcon,
  SmallBackIcon,
  SmallCalendarIcon,
  SmallCloseIcon,
  SmallSearchIcon,
} from "#/ui/icons.tsx";
import { menuRow } from "#/ui/menu.tsx";
import { RollingText } from "#/ui/rolling-text.tsx";

import { Calendar } from "./calendar.tsx";
import { TimeField } from "./time-field.tsx";

export type DateView = "list" | "calendar";

const QUICK = [
  { label: "1 week", from: soonestDue },
  { label: "1 month", from: (now: Date) => addMonths(now, 1) },
  { label: "3 months", from: (now: Date) => addMonths(now, 3) },
  { label: "6 months", from: (now: Date) => addMonths(now, 6) },
  { label: "1 year", from: (now: Date) => addMonths(now, 12) },
];

/** How long the two views take to pass each other. */
const SLIDE_MS = 340;
/** The list waits this long without typing before it gets shorter, so it holds still meanwhile. */
const REST_MS = 260;

interface Row {
  id: string;
  label: string;
  date: Date | null;
  /** On the right, where dates live. */
  detail: string;
  disabled?: boolean;
}

interface DatePanelProps {
  value: Date;
  /** Runs on every change, so the button that opened this stays true. */
  onChange: (date: Date) => void;
  /** The choice is made and the panel can close. */
  onDone: (date: Date) => void;
  /** What the button does to the date it names: "Set Sat, Jan 23". */
  doneLabel?: string;
  view: DateView;
  onViewChange: (view: DateView) => void;
  fieldRef: RefObject<HTMLInputElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
}

export function DatePanel({
  value,
  onChange,
  onDone,
  doneLabel = "Set",
  view,
  onViewChange,
  fieldRef,
  panelRef,
}: DatePanelProps) {
  const clock = useClock();
  const range = dueRange(clock.now);
  const { data: scheduled = [] } = useQuery(scheduledQuery);
  const [query, setQuery] = useState("");
  // Typing and the arrow keys choose as they go, so what the button says is always what Post will
  // do. The rows are worked out from the date before that, so they hold still meanwhile.
  const [origin, setOrigin] = useState<Date | null>(null);
  const base = origin ?? value;
  // The first and the last day may not have the time that was chosen. The days around them do.
  const [time, setTime] = useState(value);
  const [timeText, setTimeText] = useState<string | null>(null);
  const [heldRows, setHeldRows] = useState(0);
  const [sliding, setSliding] = useState(false);
  const calendar = useRef<HTMLDivElement>(null);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const listId = useId();
  const limit = limitOn(value, clock);

  const rows = rowsFor(query, base, value, clock);
  const chosenRow = rows.findIndex((row) => isUsable(row) && isSameDay(row.date, value));
  // The row that opens the calendar comes after the others.
  const calendarRow = rows.length;
  const [highlight, setHighlight] = useState(Math.max(0, chosenRow));
  const [lastView, setLastView] = useState(view);

  // Back from the calendar, the list starts on what was picked there.
  if (view !== lastView) {
    setLastView(view);
    if (view === "list" && !query) setHighlight(Math.max(0, chosenRow));
  }

  const show = (next: DateView) => {
    if (next === view) return;
    setSliding(true);
    onViewChange(next);
  };

  const type = (text: string) => {
    setHeldRows((held) => Math.max(held, rows.length));
    clearTimeout(resting.current);
    resting.current = setTimeout(() => setHeldRows(0), REST_MS);
    setQuery(text);

    const isTyped = text.trim() !== "";
    const from = query.trim() ? base : value;
    const next = rowsFor(text, from, from, clock);
    const best = next.findIndex((row) => isUsable(row) && (isTyped || isSameDay(row.date, from)));
    setHighlight(best < 0 ? next.length : best);
    // Text that isn't a date, or none at all, goes back to the date from before.
    onChange((isTyped && next[best]?.date) || from);
    setOrigin(isTyped ? from : null);
    show("list");
  };

  const openCalendar = () => {
    // It opens on the date that is chosen now, whether that was typed or not.
    setOrigin(null);
    setQuery("");
    setHeldRows(0);
    setTime(value);
    show("calendar");
  };

  const choose = (index: number) => {
    if (index === calendarRow) {
      openCalendar();
      return;
    }
    const row = rows[index];
    if (row && isUsable(row)) onDone(row.date);
  };

  const move = (by: number) => {
    const count = rows.length + 1;
    let next = highlight;
    do next = (next + by + count) % count;
    while (rows[next]?.disabled && next !== highlight);
    setHighlight(next);
    const row = rows[next];
    if (row && isUsable(row)) {
      setOrigin(base);
      onChange(row.date);
    }
  };

  // A time still being typed counts too, so Enter and Done never use the one before it.
  const typedTime = timeText?.trim() ? parseTime(timeText) : null;
  const typed = typedTime && withTime(value, typedTime);
  const outOfRange = typed !== null && dueStatus(typed, range) !== "ok";
  const timeIsWrong = outOfRange || (Boolean(timeText?.trim()) && !typed);
  const finish = () => {
    if (!timeIsWrong) onDone(typed ?? value);
  };
  const chooseTime = (date: Date) => {
    const possible = clampDue(date, range);
    setTime(possible);
    onChange(possible);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const { key, target } = event;
    const typesHere = target instanceof HTMLInputElement;
    if (key.length === 1 && key !== " " && !typesHere) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // Typing starts a date from anywhere in the panel.
      event.preventDefault();
      event.stopPropagation();
      fieldRef.current?.focus();
      type(query + key);
      return;
    }
    if (view === "calendar") {
      if (key === "Backspace" && !typesHere) show("list");
      if (key === "Enter" && target === fieldRef.current) {
        event.preventDefault();
        finish();
      }
      return;
    }
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      move(key === "ArrowDown" ? 1 : -1);
    } else if (key === "Enter" && !(target instanceof HTMLButtonElement)) {
      event.preventDefault();
      choose(highlight);
    } else if (key === "ArrowRight" && !query && highlight === calendarRow) {
      event.preventDefault();
      openCalendar();
    }
  };

  // The keyboard goes along: to the chosen day, and back to the field.
  const shownView = useRef<DateView>(undefined);
  useEffect(() => {
    if (shownView.current === view) return;
    const isOpening = shownView.current === undefined;
    shownView.current = view;
    if (isOpening && view === "list") return;
    if (!isTouch()) {
      const day = calendar.current?.querySelector<HTMLElement>("[data-cursor]");
      const target = view === "calendar" ? day : fieldRef.current;
      // The ring is for finding your way with the keyboard, so nobody needs it yet.
      target?.focus(
        isOpening ? { preventScroll: true, focusVisible: false } : { preventScroll: true },
      );
    }
    const timer = setTimeout(() => setSliding(false), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [view, fieldRef]);

  useEffect(() => () => clearTimeout(resting.current), []);

  const forward = view === "calendar" ? 1 : -1;

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="flex min-h-0 flex-col outline-none"
    >
      <div className="flex h-11 shrink-0 items-center border-b border-line max-tablet:h-13">
        <LeadingSlot view={view} onBack={() => show("list")} />
        <input
          ref={fieldRef}
          value={query}
          onChange={(event) => type(event.target.value)}
          placeholder="Type a date, like “in 6 weeks”"
          aria-label="Type a date"
          role="combobox"
          aria-expanded={view === "list"}
          aria-controls={listId}
          aria-activedescendant={view === "list" ? `${listId}-${highlight}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          className="h-full min-w-0 grow bg-transparent text-14 outline-none max-tablet:text-16"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              type("");
              fieldRef.current?.focus();
            }}
            className="press hit mr-2 flex size-7 items-center justify-center rounded-[7px] text-ink-3 hover:bg-fill hover:text-ink"
          >
            <SmallCloseIcon />
          </button>
        )}
      </div>

      <div
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain",
          sliding && "pointer-events-none",
        )}
      >
        <AutoHeight className="relative" instant={!sliding}>
          <AnimatePresence initial={false} mode="popLayout" custom={forward}>
            {view === "list" ? (
              <Panel key="list" direction={forward}>
                <div
                  id={listId}
                  role="listbox"
                  aria-label="When it goes out"
                  className="p-1 [--row:36px] max-tablet:[--row:44px]"
                >
                  {/* The row below rides along on this edge, so the panel never has a gap in it. */}
                  <div
                    className="overflow-clip transition-[height] duration-200 ease-out"
                    style={{
                      height: `calc(var(--row) * ${Math.max(heldRows, rows.length)})`,
                    }}
                  >
                    {rows.map((row, index) => (
                      <DateRow
                        key={row.id}
                        id={`${listId}-${index}`}
                        icon={index === chosenRow && <CheckIcon className="text-ink!" />}
                        label={row.label}
                        detail={row.detail}
                        chosen={index === chosenRow}
                        disabled={row.disabled}
                        struck={row.disabled && row.date !== null}
                        highlighted={index === highlight}
                        onHighlight={() => setHighlight(index)}
                        onChoose={() => choose(index)}
                      />
                    ))}
                  </div>
                  <div className="-mx-1 my-1 h-px bg-line" />
                  <DateRow
                    id={`${listId}-${calendarRow}`}
                    icon={<SmallCalendarIcon />}
                    label="Pick a date and time"
                    detail={<ChevronRightIcon />}
                    highlighted={highlight === calendarRow}
                    onHighlight={() => setHighlight(calendarRow)}
                    onChoose={openCalendar}
                  />
                </div>
              </Panel>
            ) : (
              <Panel key="calendar" direction={forward}>
                <div ref={calendar} data-calendar>
                  <Calendar
                    value={value}
                    range={range}
                    busy={scheduled.map(({ dueAt }) => new Date(dueAt))}
                    onSelect={(day) => onChange(clampDue(withTime(day, time), range))}
                    onDone={finish}
                  />
                  {/* Stays in sight when the panel is too short for the whole month. */}
                  <div className="sticky bottom-0 z-1 border-t border-line bg-floating px-3.5">
                    <div className="flex h-13 items-center justify-between max-tablet:h-17">
                      <TimeField
                        value={value}
                        text={timeText}
                        onText={setTimeText}
                        onChange={chooseTime}
                        onDone={finish}
                        outOfRange={outOfRange}
                      />
                      <Button
                        variant="solid"
                        size={32}
                        className="gap-1! max-tablet:h-11! max-tablet:px-4! max-tablet:text-15!"
                        disabled={timeIsWrong}
                        onClick={finish}
                      >
                        {doneLabel} <RollingText>{formatDayShort(value, clock)}</RollingText>
                      </Button>
                    </div>
                    <AutoHeight>
                      {limit && (
                        <p
                          role="status"
                          className={cn(
                            "-mt-1 pb-3 text-13 transition-colors duration-140",
                            outOfRange ? "text-liked" : "text-ink-3",
                          )}
                        >
                          {limit}
                        </p>
                      )}
                    </AutoHeight>
                  </div>
                </div>
              </Panel>
            )}
          </AnimatePresence>
        </AutoHeight>
      </div>
    </div>
  );
}

/** The day, and how much of it can be used when it is the first or the last one. */
function limitOn(day: Date, clock: Clock) {
  const { first, last, soonest, latest } = dueRange(clock.now);
  if (isSameDay(day, first)) return `From ${formatTime(soonest, clock)} on this day`;
  return isSameDay(day, last) && `Until ${formatTime(latest, clock)} on this day`;
}

const isUsable = (row: Row): row is Row & { date: Date } => row.date !== null && !row.disabled;

function rowsFor(query: string, base: Date, value: Date, clock: Clock): Row[] {
  return query.trim() ? typedRows(query, base, clock) : quickRows(base, value, clock);
}

/** Every choice keeps the time you chose. A date that isn't one of them gets a row of its own. */
function quickRows(base: Date, value: Date, clock: Clock): Row[] {
  const range = dueRange(clock.now);
  const rows = QUICK.map(({ label, from }) => {
    const date = clampDue(withTime(from(clock.now), base), range);
    const format = isSameDay(date, value) ? formatWhen : formatWeekday;
    return { id: label, label, date, detail: format(date, clock) };
  });
  if (rows.some(({ date }) => isSameDay(date, base))) return rows;
  const current = {
    id: "current",
    label: formatWeekday(base, clock),
    date: base,
    detail: formatShortTime(base, clock),
  };
  return [current, ...rows];
}

function typedRows(query: string, base: Date, clock: Clock): Row[] {
  const range = dueRange(clock.now);
  const found = suggestDates(query, base, range);
  if (found.length === 0) {
    // One or two characters are the start of something, not a mistake.
    const label = query.trim().length < 3 ? "Keep typing" : "No date found";
    return [{ id: "none", label, date: null, detail: "Try “march 3”", disabled: true }];
  }
  const rows: Row[] = found.map(({ label, date, status, timed }) => ({
    id: label,
    label,
    date,
    detail: formatWeekday(date, clock) + (timed ? `, ${formatShortTime(date, clock)}` : ""),
    disabled: status !== "ok",
  }));
  const [first] = found;
  if (first && first.status !== "ok") {
    const date = nearestTo(first, range);
    const label = first.status === "late" ? "Latest possible" : "Soonest possible";
    rows.push({ id: "limit", label, date, detail: formatWhen(date, clock) });
  }
  return rows;
}

interface DateRowProps {
  id: string;
  icon: ReactNode;
  label: string;
  detail: ReactNode;
  chosen?: boolean;
  disabled?: boolean;
  /** For a day we understood but can't use. */
  struck?: boolean;
  highlighted: boolean;
  onHighlight: () => void;
  onChoose: () => void;
}

function DateRow({
  id,
  icon,
  label,
  detail,
  chosen = false,
  disabled = false,
  struck = false,
  highlighted,
  onHighlight,
  onChoose,
}: DateRowProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={chosen}
      aria-disabled={disabled}
      tabIndex={-1}
      onPointerMove={() => !disabled && !highlighted && onHighlight()}
      onClick={onChoose}
      className={cn(
        menuRow,
        disabled ? "text-ink-3!" : "active:bg-fill-strong",
        highlighted && !disabled && "bg-fill",
      )}
    >
      <span className="flex w-4 shrink-0 justify-center">{icon}</span>
      <span className="min-w-0 grow truncate">{label}</span>
      <span
        className={cn(
          "shrink-0 text-ink-3 [&_svg]:text-ink-3!",
          struck && "line-through decoration-1",
        )}
      >
        {detail}
      </span>
    </div>
  );
}

/** Magnifier in the list, back arrow in the calendar. The two share one place. */
function LeadingSlot({ view, onBack }: { view: DateView; onBack: () => void }) {
  return (
    <span className="relative flex h-full w-10 shrink-0 items-center justify-center pl-1 text-ink-3">
      <AnimatePresence initial={false} mode="popLayout">
        <m.span
          key={view}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.16 }}
        >
          {view === "list" ? (
            <SmallSearchIcon />
          ) : (
            <button
              type="button"
              aria-label="Back to the list"
              onClick={onBack}
              className="press hit flex size-7 items-center justify-center rounded-[7px] text-ink-2 hover:bg-fill hover:text-ink"
            >
              <SmallBackIcon />
            </button>
          )}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

function Panel({ direction, children }: { direction: number; children: ReactNode }) {
  return (
    <m.div
      className="w-full"
      custom={direction}
      variants={{
        enter: (from: number) => ({ x: `${from * 100}%` }),
        shown: { x: 0 },
        leave: (from: number) => ({ x: `${from * -100}%` }),
      }}
      initial="enter"
      animate="shown"
      exit="leave"
      transition={slide}
    >
      {children}
    </m.div>
  );
}
