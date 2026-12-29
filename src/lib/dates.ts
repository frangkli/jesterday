import { MONTHS } from "./days.ts";

/** Every date people read is written here, so it always says the same thing in the same words. */

/** When and where the reader is. The server and the browser get the same one, so they agree. */
export interface Clock {
  now: Date;
  timeZone: string;
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const NBSP = "\u00A0";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(timeZone: string) {
  const known = formats.get(timeZone);
  if (known) return known;
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  formats.set(timeZone, format);
  return format;
}

/** A date whose UTC fields say what a clock on the wall says in that time zone. */
function onTheWall(date: Date, timeZone: string) {
  const fields: Record<string, number> = {};
  for (const { type, value } of formatFor(timeZone).formatToParts(date))
    fields[type] = Number(value);
  const { year = 0, month = 1, day, hour, minute } = fields;
  return new Date(Date.UTC(year, month - 1, day, hour, minute));
}

/** How far a clock there is ahead of one in UTC at a moment, in milliseconds. */
const offsetAt = (date: Date, timeZone: string) =>
  onTheWall(date, timeZone).getTime() - Math.floor(date.getTime() / MINUTE) * MINUTE;

/**
 * The other way. The clocks may change between the moment in question and the same time in UTC, so
 * that one is only a first guess.
 */
function fromTheWall(wall: Date, timeZone: string) {
  const guess = wall.getTime() - offsetAt(wall, timeZone);
  return new Date(wall.getTime() - offsetAt(new Date(guess), timeZone));
}

/**
 * Months from now where the reader is. `defaultDue` only knows the zone of the machine it runs on,
 * and while the first HTML is written that is the server's.
 */
export function monthsFromNow({ now, timeZone }: Clock, months: number) {
  const wall = onTheWall(now, timeZone);
  const [year, month, day] = [
    wall.getUTCFullYear(),
    wall.getUTCMonth() + months,
    wall.getUTCDate(),
  ];
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  wall.setUTCDate(1);
  wall.setUTCMonth(month, Math.min(day, lastDay));
  return fromTheWall(wall, timeZone);
}
export const monthFromNow = (clock: Clock) => monthsFromNow(clock, 1);

/** When the next months start, where the reader is, and what they are called. */
export function nextMonths({ now, timeZone }: Clock, count: number) {
  const wall = onTheWall(now, timeZone);
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + index + 1, 1));
    const isJanuary = start.getUTCMonth() === 0;
    const name = MONTHS[start.getUTCMonth()]?.slice(0, 3) ?? "";
    return {
      start: fromTheWall(start, timeZone),
      name: isJanuary ? String(start.getUTCFullYear()) : name,
      isJanuary,
      startsQuarter: start.getUTCMonth() % 3 === 0,
    };
  });
}

/** Calendar days from now, where the reader is. */
function daysAway(date: Date, { now, timeZone }: Clock) {
  const [then, today] = [onTheWall(date, timeZone), onTheWall(now, timeZone)];
  return Math.floor(then.getTime() / DAY) - Math.floor(today.getTime() / DAY);
}

/** The year is left out until it could be mistaken for another one. */
const needsYear = (date: Date, clock: Clock) => Math.abs(daysAway(date, clock)) > 330;

/** "Jan 23", for where there is no room for a year. */
export function formatDayOnly(date: Date, { timeZone }: Clock) {
  const wall = onTheWall(date, timeZone);
  return `${MONTHS[wall.getUTCMonth()]?.slice(0, 3)}${NBSP}${wall.getUTCDate()}`;
}

/** "Jan 23", or "Jan 23, 2028" */
export function formatDay(date: Date, clock: Clock) {
  const day = formatDayOnly(date, clock);
  const year = onTheWall(date, clock.timeZone).getUTCFullYear();
  return needsYear(date, clock) ? `${day},${NBSP}${year}` : day;
}

/** "Sat, Jan 23" */
export function formatWeekday(date: Date, clock: Clock) {
  const weekday = WEEKDAYS[onTheWall(date, clock.timeZone).getUTCDay()]?.slice(0, 3);
  return `${weekday},${NBSP}${formatDay(date, clock)}`;
}

/** The day in as few words as stay clear: "Sat, Jan 23", or "Dec 23, 2027" without the weekday. */
export const formatDayShort = (date: Date, clock: Clock) =>
  needsYear(date, clock) ? formatDay(date, clock) : formatWeekday(date, clock);

/** "Saturday, January 23, 2027" */
export function formatLong(date: Date, { timeZone }: Clock) {
  const wall = onTheWall(date, timeZone);
  const [weekday, month] = [WEEKDAYS[wall.getUTCDay()], MONTHS[wall.getUTCMonth()]];
  return `${weekday}, ${month}${NBSP}${wall.getUTCDate()}, ${wall.getUTCFullYear()}`;
}

/** "January 2027" */
export function formatMonth(date: Date, { timeZone }: Clock) {
  const wall = onTheWall(date, timeZone);
  return `${MONTHS[wall.getUTCMonth()]}${NBSP}${wall.getUTCFullYear()}`;
}

/** "9:07 PM" */
export function formatTime(date: Date, { timeZone }: Clock) {
  const wall = onTheWall(date, timeZone);
  const hours = wall.getUTCHours();
  const minutes = String(wall.getUTCMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes}${NBSP}${hours < 12 ? "AM" : "PM"}`;
}

/** "Saturday, January 23, 2027 at 9:07 PM" */
export const formatFull = (date: Date, clock: Clock) =>
  `${formatLong(date, clock)} at ${formatTime(date, clock)}`;

/** "9 AM", "9:07 PM" */
export const formatShortTime = (date: Date, clock: Clock) =>
  formatTime(date, clock).replace(":00", "");

/** Whether someone chose a time, instead of leaving it at the time it is while they write. */
const hasOwnTime = (date: Date, clock: Clock) =>
  formatTime(date, clock) !== formatTime(clock.now, clock);

/** "Sat, Jan 23", with the time once it was chosen: "Sat, Jan 23, 9 AM" */
export function formatWhen(date: Date, clock: Clock) {
  const day = formatWeekday(date, clock);
  return hasOwnTime(date, clock) ? `${day}, ${formatShortTime(date, clock)}` : day;
}

/** `formatWhen` for a phone. What is left out is in the sentence above the button. */
export const formatWhenShort = (date: Date, clock: Clock) =>
  hasOwnTime(date, clock) && !needsYear(date, clock)
    ? `${formatDay(date, clock)}, ${formatShortTime(date, clock)}`
    : formatDayShort(date, clock);

/** "now", "4m", "3h", "2d", then the date. */
export function formatAge(date: Date, clock: Clock) {
  const minutes = Math.floor((clock.now.getTime() - date.getTime()) / MINUTE);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)}d`;
  return formatDay(date, clock);
}

/** About how many, to the nearest. */
export const monthsBetween = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / (30.44 * DAY));

/** "7 days", "6 weeks", "5 months". Weeks are used until months are close enough. */
export function formatWait(from: Date, to: Date, { timeZone }: Pick<Clock, "timeZone">) {
  const clock = { now: from, timeZone };
  const count = (number: number, unit: string) =>
    `${number}${NBSP}${unit}${number === 1 ? "" : "s"}`;
  const days = daysAway(to, clock);
  if (days < 14) return count(days, "day");
  const isWholeMonth =
    onTheWall(to, timeZone).getUTCDate() === onTheWall(from, timeZone).getUTCDate();
  if (days < 60 && !isWholeMonth) return count(Math.round(days / 7), "week");
  const months = monthsBetween(from, to);
  return months === 12 ? count(1, "year") : count(months, "month");
}

/** "in 3 weeks" */
export function formatDistance(date: Date, clock: Clock) {
  const days = daysAway(date, clock);
  if (days < 2) return days < 1 ? "today" : "tomorrow";
  return `in ${formatWait(clock.now, date, clock)}`;
}

/** A post that took longer than this to go out waited longer than most. */
const LONG_WAIT_DAYS = 60;

/** "6 months earlier", for something that was written long before people read it. */
export function formatLongWait(writtenAt: Date, publishedAt: Date, clock: Clock) {
  const isLong = publishedAt.getTime() - writtenAt.getTime() > LONG_WAIT_DAYS * DAY;
  return isLong ? `${formatWait(writtenAt, publishedAt, clock)} earlier` : null;
}

/** What is left of something that ends: "2 days left", "5 minutes left" */
export function formatLeft(end: Date, { now }: Clock) {
  const minutes = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / MINUTE));
  const [count, unit] =
    minutes < 60
      ? [minutes, "minute"]
      : minutes < 1440
        ? [Math.floor(minutes / 60), "hour"]
        : [Math.floor(minutes / 1440), "day"];
  return `${count} ${unit}${count === 1 ? "" : "s"} left`;
}

/** How long a video takes: "0:07" */
export const formatSeconds = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
