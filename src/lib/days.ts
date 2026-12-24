import { latestDue, soonestDue } from "#/shared/schedule.ts";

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

/** When a post can go out, seen from `now`. */
export interface DueRange {
  now: Date;
  soonest: Date;
  latest: Date;
  /** The days those are on. Only part of each can be used. */
  first: Date;
  last: Date;
}

export function dueRange(now: Date): DueRange {
  const [soonest, latest] = [soonestDue(now), latestDue(now)];
  return { now, soonest, latest, first: startOfDay(soonest), last: startOfDay(latest) };
}

export type DayStatus = "ok" | "soon" | "late";

export function dayStatus(date: Date, { first, last }: DueRange): DayStatus {
  const day = startOfDay(date);
  if (day < first) return "soon";
  return day > last ? "late" : "ok";
}

/** The same for a moment, to the minute, because that is as exact as anyone can choose. */
export function dueStatus(date: Date, { soonest, latest }: DueRange): DayStatus {
  if (date < withTime(soonest, soonest)) return "soon";
  return date > latest ? "late" : "ok";
}

/** The nearest moment a post can go out. */
export function clampDue(date: Date, { soonest, latest }: DueRange) {
  if (date < soonest) return soonest;
  return date > latest ? latest : date;
}
