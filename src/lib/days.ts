import { addMonths, MAX_MONTHS } from "#/shared/schedule.ts";

/** Days as this device counts them, for choosing one. What people read comes from dates.ts. */
const DAY = 86_400_000;

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function daysInMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function isSameDay(a: Date, b: Date) {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

export function daysBetween(from: Date, to: Date) {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY);
}

export function withTime(day: Date, time: Date) {
  const next = new Date(day);
  next.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return next;
}

/** The soonest and latest day a post can go out, seen from `now`. */
export interface DueRange {
  now: Date;
  first: Date;
  last: Date;
}

export const dueRange = (now: Date): DueRange => ({
  now,
  first: startOfDay(addDays(now, 7)),
  last: startOfDay(addMonths(now, MAX_MONTHS)),
});

export type DayStatus = "ok" | "soon" | "late";

export function dayStatus(date: Date, { first, last }: DueRange): DayStatus {
  const day = startOfDay(date);
  if (day < first) return "soon";
  return day > last ? "late" : "ok";
}

export function clampDay(date: Date, range: DueRange) {
  const status = dayStatus(date, range);
  if (status === "soon") return withTime(range.first, date);
  if (status === "late") return withTime(range.last, date);
  return date;
}
