import { type Clock, formatShortTime, formatWeekday, formatWhen } from "#/lib/dates.ts";
import { clampDue, dueRange, isSameDay, withTime } from "#/lib/days.ts";
import { nearestTo, suggestDates } from "#/lib/parse-date.ts";
import { addMonths, soonestDue } from "#/shared/schedule.ts";

const QUICK = [
  { label: "1 week", from: soonestDue },
  { label: "1 month", from: (now: Date) => addMonths(now, 1) },
  { label: "3 months", from: (now: Date) => addMonths(now, 3) },
  { label: "6 months", from: (now: Date) => addMonths(now, 6) },
  { label: "1 year", from: (now: Date) => addMonths(now, 12) },
];

/** A date that the list offers. */
export interface DateChoice {
  id: string;
  label: string;
  date: Date | null;
  /** On the right, where dates live. */
  detail: string;
  disabled?: boolean;
}

export const isUsable = (row: DateChoice): row is DateChoice & { date: Date } =>
  row.date !== null && !row.disabled;

/** What the list offers for what is typed. `base` is the date it starts from, `value` the chosen one. */
export function rowsFor(query: string, base: Date, value: Date, clock: Clock): DateChoice[] {
  return query.trim() ? typedRows(query, base, clock) : quickRows(base, value, clock);
}

/** Every choice keeps the time you chose. A date that isn't one of them gets a row of its own. */
function quickRows(base: Date, value: Date, clock: Clock): DateChoice[] {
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

function typedRows(query: string, base: Date, clock: Clock): DateChoice[] {
  const range = dueRange(clock.now);
  const found = suggestDates(query, base, range);
  if (found.length === 0) {
    // One or two characters are the start of something, not a mistake.
    const label = query.trim().length < 3 ? "Keep typing" : "No date found";
    return [{ id: "none", label, date: null, detail: "Try “march 3”", disabled: true }];
  }
  const rows: DateChoice[] = found.map(({ label, date, status, timed }) => ({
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
