import { addMonths } from "#/shared/schedule.ts";

import {
  addDays,
  clampDue,
  type DayStatus,
  dayStatus,
  daysInMonth,
  type DueRange,
  dueStatus,
  MONTHS,
  startOfDay,
  withTime,
} from "./days.ts";

export interface DateSuggestion {
  /** How we read what was typed, such as "In 6 weeks". */
  label: string;
  date: Date;
  status: DayStatus;
  /** True when the text also named a time of day. */
  timed: boolean;
}

interface Found {
  label: string;
  date: Date;
}

const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

const UNITS = [
  { name: "week", short: ["w", "wk", "wks"], add: (to: Date, n: number) => addDays(to, n * 7) },
  { name: "month", short: ["m", "mo", "mos"], add: (to: Date, n: number) => addMonths(to, n) },
  { name: "year", short: ["y", "yr", "yrs"], add: (to: Date, n: number) => addMonths(to, n * 12) },
  { name: "day", short: ["d"], add: (to: Date, n: number) => addDays(to, n) },
] as const;

/** Numbers that mean months to most people, such as the ones in the quick choices. */
const MONTHLY = new Set([3, 6, 12, 18]);

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAY = /^(?:sun|mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|[a-z]+day)$/;

/** Days people call by name. Month is counted from 0. More exact names come first. */
const NAMED_DAYS: { label: string; match: string[]; on: (year: number) => Date }[] = [
  {
    label: "New Year’s Eve",
    match: ["new year's eve", "new years eve", "nye"],
    on: (y) => new Date(y, 11, 31),
  },
  {
    label: "New Year’s Day",
    match: ["new year's day", "new years day", "new year"],
    on: (y) => new Date(y, 0, 1),
  },
  { label: "Valentine’s Day", match: ["valentine"], on: (y) => new Date(y, 1, 14) },
  { label: "Easter", match: ["easter"], on: easter },
  { label: "Start of spring", match: ["spring"], on: (y) => new Date(y, 2, 20) },
  { label: "Start of summer", match: ["summer"], on: (y) => new Date(y, 5, 21) },
  { label: "Start of autumn", match: ["autumn", "fall"], on: (y) => new Date(y, 8, 23) },
  { label: "Start of winter", match: ["winter"], on: (y) => new Date(y, 11, 21) },
  { label: "Halloween", match: ["halloween"], on: (y) => new Date(y, 9, 31) },
  {
    label: "Thanksgiving",
    match: ["thanksgiving"],
    on: (y) => new Date(y, 10, 22 + ((11 - new Date(y, 10, 1).getDay()) % 7)),
  },
  { label: "Christmas Eve", match: ["christmas eve", "xmas eve"], on: (y) => new Date(y, 11, 24) },
  { label: "Christmas Day", match: ["christmas", "xmas"], on: (y) => new Date(y, 11, 25) },
];

/** Western Easter, by the usual church arithmetic. */
function easter(year: number) {
  const a = year % 19;
  const century = Math.floor(year / 100);
  const b = year % 100;
  const c = Math.floor((8 * century + 13) / 25);
  const d = (19 * a + century - Math.floor(century / 4) - c + 15) % 30;
  const e = (32 + 2 * (century % 4) + 2 * Math.floor(b / 4) - d - (b % 4)) % 7;
  const f = Math.floor((a + 11 * d + 22 * e) / 451);
  const day = d + e - 7 * f + 114;
  return new Date(year, Math.floor(day / 31) - 1, (day % 31) + 1);
}

function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The years a day can still fall in. */
const yearsFrom = ({ now }: DueRange) => [0, 1, 2].map((years) => now.getFullYear() + years);

/** The first time this day comes round that is far enough away to use. */
function nextYearly(on: (year: number) => Date, range: DueRange) {
  const dates = yearsFrom(range).map(on);
  return dates.find((date) => date >= range.first) ?? on(range.now.getFullYear() + 1);
}

function readNumber(word: string): number | null {
  if (/^\d{1,5}$/.test(word)) return Number(word);
  if (word === "a" || word === "an") return 1;
  if (word === "few") return 3;
  const index = NUMBER_WORDS.indexOf(word);
  return index > 0 ? index : null;
}

function atTime(hours: number, minutes: number) {
  if (hours > 23 || minutes > 59) return null;
  return new Date(2000, 0, 1, hours, minutes);
}

function toHours(hours: number, half: string | undefined) {
  if (half?.startsWith("p") && hours < 12) return hours + 12;
  if (half?.startsWith("a") && hours === 12) return 0;
  return hours;
}

/** Reads and removes a time of day: "9am", "at 19:30", "7 in the morning", "noon". */
function takeTime(text: string): { rest: string; time: Date | null } {
  const without = (part: string) => text.replace(part, " ").replace(/ +/g, " ").trim();
  const named = /\b(?:at )?(noon|midday|midnight)\b/.exec(text);
  if (named) return { rest: without(named[0]), time: atTime(named[1] === "midnight" ? 0 : 12, 0) };

  const spoken =
    /\b(?:at )?(\d{1,2})(?::(\d{1,2}))? (?:in the (morning|afternoon|evening)|at (night))\b/.exec(
      text,
    );
  if (spoken) {
    const half = spoken[3] === "morning" ? "a" : "p";
    const time = atTime(toHours(Number(spoken[1]), half), Number(spoken[2] ?? 0));
    if (time) return { rest: without(spoken[0]), time };
  }
  const match =
    /\b(?:at )?(\d{1,2})(?::(\d{1,2}))? ?(am|pm|a\.m\.|p\.m\.)(?!\w)/.exec(text) ??
    /\b(?:at )?(\d{1,2}):(\d{1,2})\b/.exec(text) ??
    /\bat (\d{1,2})$/.exec(text);
  const time = match && atTime(toHours(Number(match[1]), match[3]), Number(match[2] ?? 0));
  return time ? { rest: without(match[0]), time } : { rest: text, time: null };
}

export function parseTime(text: string): Date | null {
  const clean = text.replaceAll("\u00A0", " ").trim().toLowerCase();
  const short = /^(\d{1,2})(?::(\d{1,2})|(\d{2}))? ?(a|p)?m?$/.exec(clean);
  if (short) return atTime(toHours(Number(short[1]), short[4]), Number(short[2] ?? short[3] ?? 0));
  const { rest, time } = takeTime(clean);
  return rest ? null : time;
}

/** Whether more typing could still turn this into a time, so it isn't marked wrong too early. */
export function couldBeTime(text: string) {
  const clean = text.replaceAll("\u00A0", " ").trim().toLowerCase();
  if (parseTime(clean)) return true;
  if (/^\d{1,2}:?$/.test(clean)) return Number(clean.replace(":", "")) < 24;
  if (/^\d{1,2}(?::\d{1,2})? (?:i|at)/.test(clean)) {
    const tail = clean.replace(/^[\d:]+ /, "");
    return ["in the morning", "in the afternoon", "in the evening", "at night"].some((words) =>
      words.startsWith(tail),
    );
  }
  return ["", "noon", "midday", "midnight"].some((word) => word.startsWith(clean));
}

function readDurations(text: string, { now }: DueRange): Found[] {
  const says = text.startsWith("in ") ? "In " : "";
  const plain = text
    .replace(/^in /, "")
    .replace(/ from (?:now|today)$/, "")
    .replace(/^(?:a )?couple (?:of )?/, "2 ")
    .replace(/^a few /, "few ")
    .replace(/^(\w+) fortnights?$/, (_, count: string) => `${(readNumber(count) ?? 1) * 2} weeks`);

  if (/^(?:a )?half (?:a |an )?year$/.test(plain)) {
    return [{ label: `${says}6 months`, date: addMonths(now, 6) }];
  }
  // "a month and a half", "2 and a half years", "1.5 months"
  const half =
    /^(\w+) (week|month|year)s? and a half$/.exec(plain) ??
    /^(\w+) and a half (week|month|year)s?$/.exec(plain) ??
    /^(\d+)\.5 (week|month|year)s?$/.exec(plain);
  if (half) {
    const count = readNumber(half[1] ?? "");
    if (count === null) return [];
    if (half[2] === "year") {
      const months = count * 12 + 6;
      return [{ label: `${says}${months} months`, date: addMonths(now, months) }];
    }
    const date =
      half[2] === "month" ? addDays(addMonths(now, count), 15) : addDays(now, count * 7 + 4);
    const label = count === 1 ? `a ${half[2]} and a half` : `${count} and a half ${half[2] ?? ""}s`;
    return [{ label: says ? `In ${label}` : capitalise(label), date }];
  }

  // "3 weeks 2 days", "a year and a month"
  const parts = plain.split(/,? and |, | (?=\d)/).map((part) => /^(\w+) ?([a-z]+)$/.exec(part));
  if (parts.length > 1) {
    let date = now;
    const words: string[] = [];
    for (const part of parts) {
      const count = readNumber(part?.[1] ?? "");
      const unit = UNITS.find(({ name }) => part?.[2] === name || part?.[2] === `${name}s`);
      if (!count || !unit) return [];
      date = unit.add(date, count);
      words.push(`${count} ${unit.name}${count === 1 ? "" : "s"}`);
    }
    return [{ label: says + words.join(" and "), date }];
  }

  const match = /^(\w+) ?([a-z]*)$/.exec(plain);
  if (!match) return [];
  // "6mo" arrives as one word.
  const glued = /^(\d{1,5})([a-z]+)$/.exec(match[1] ?? "");
  const count = readNumber(glued?.[1] ?? match[1] ?? "");
  const unit = glued?.[2] ?? match[2] ?? "";
  if (count === null || count === 0) return [];
  // "a" and "an" alone are the start of a word, not a number. "2027" alone is a year.
  if (!unit && ((!/\d/.test(plain) && !says) || count > 999)) return [];
  const units = UNITS.filter(
    ({ name, short }) => `${name}s`.startsWith(unit) || (short as readonly string[]).includes(unit),
  );
  // Only a number so far. Put the likelier unit first, because Enter takes the first one.
  if (!unit && MONTHLY.has(count)) {
    units.sort((a, b) => Number(b.name === "month") - Number(a.name === "month"));
  }
  return units.map(({ name, add }) => ({
    label: `${says}${count} ${name}${count === 1 ? "" : "s"}`,
    date: add(now, count),
  }));
}

/** A day in a month, or the month's last day when it is too short. "February 30" is a near miss. */
function dayIn(year: number, month: number, day: number) {
  return new Date(year, month, Math.min(day, daysInMonth(new Date(year, month, 1))));
}

interface OnDay {
  year?: number | null;
  /** A weekday that was typed along with the date, counted from Sunday. */
  weekday?: number;
  /** For "end of march", where the last day is what was meant. */
  last?: boolean;
}

function dayOfMonth(
  range: DueRange,
  month: number,
  day: number,
  { year, weekday, last }: OnDay = {},
): Found[] {
  if (month < 0 || month > 11 || day < 1 || day > 31) return [];
  const on = (y: number) => dayIn(y, month, day);
  const name = (date: Date) => `${MONTHS[month]} ${date.getDate()}`;
  if (year) return [{ label: `${name(on(year))}, ${year}`, date: on(year) }];

  const next = nextYearly(on, range);
  // A year that fits what was typed better: one with a February 29, or with that weekday.
  const better = yearsFrom(range)
    .map(on)
    .find(
      (date) =>
        date > next &&
        (weekday === undefined || date.getDay() === weekday) &&
        (last || date.getDate() === day),
    );
  const fits =
    (last || next.getDate() === day) && (weekday === undefined || next.getDay() === weekday);
  if (fits || !better) return [{ label: name(next), date: next }];
  const other = { label: `${name(better)}, ${better.getFullYear()}`, date: better };
  // A day that doesn't exist this year moves on. A weekday that is off was more likely a slip.
  const exists = last || next.getDate() === day;
  return exists
    ? [{ label: name(next), date: next }, other]
    : [other, { label: name(next), date: next }];
}

function readMonth(word: string) {
  if (word.length < 3) return -1;
  return MONTHS.findIndex(
    (name) => name.toLowerCase().startsWith(word) || (word === "sept" && name === "September"),
  );
}

/** Dates with a month in them. A bare number after the day is a time, or a two-digit year. */
function readCalendar(text: string, range: DueRange): { found: Found[]; hour?: number } {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso)
    return {
      found: dayOfMonth(range, Number(iso[2]) - 1, Number(iso[3]), { year: Number(iso[1]) }),
    };

  const numeric = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?$/.exec(text);
  if (numeric) {
    const [first, second] = [Number(numeric[1]), Number(numeric[2])];
    const year = numeric[3] ? (Number(numeric[3]) % 2000) + 2000 : null;
    // 23/1 can only be the 23rd of January.
    const [month, day] = first > 12 ? [second, first] : [first, second];
    return { found: dayOfMonth(range, month - 1, day, { year }) };
  }

  const ordinal = /^(?:the )?(\d{1,2})(st|nd|rd|th)?$/.exec(text);
  if (ordinal && (ordinal[2] || text.startsWith("the "))) {
    const day = Number(ordinal[1]);
    if (day < 1 || day > 31) return { found: [] };
    let month = new Date(range.first.getFullYear(), range.first.getMonth(), 1);
    while (daysInMonth(month) < day || addDays(month, day - 1) < range.first) {
      month = addMonths(month, 1);
    }
    return { found: dayOfMonth(range, month.getMonth(), day) };
  }

  const words = text
    .replace(/^(?:on|next|in|this) /, "")
    .replace(/\blast day\b/, "end")
    .replace(/\bfirst(?: day)?\b/, "1")
    .split(/[ ,]+/)
    .filter((word) => word && word !== "of" && word !== "the");
  // "sat, jan 23": the date decides, and the weekday mostly repeats it.
  const named = words.length > 1 && WEEKDAY.test(words[0] ?? "") ? words.shift() : undefined;
  const weekday = named ? WEEKDAYS.findIndex((name) => name.startsWith(named)) : -1;

  const parts: Record<string, number> = { mid: 15, middle: 15, early: 1, start: 1, beginning: 1 };
  let last = false;
  let month = -1;
  let day: number | null = null;
  let year: number | null = null;
  let hour: number | undefined;
  for (const word of words) {
    const number = /^(\d{1,4})(?:st|nd|rd|th)?$/.exec(word);
    if (number) {
      const value = Number(number[1]);
      if (word.length === 4) year = value;
      else if (day === null) day = value;
      else if (value >= 26 && value <= 99 && year === null) year = 2000 + value;
      else if (value < 24 && hour === undefined) hour = value;
      else return { found: [] };
    } else if (day === null && word in parts) {
      day = parts[word] ?? null;
    } else if (day === null && (word === "end" || word === "late")) {
      last = word === "end";
      day = last ? 31 : 25;
    } else {
      const index = readMonth(word);
      if (index < 0 || month >= 0) return { found: [] };
      month = index;
    }
  }
  if (month < 0) return { found: [] };
  const on = { year, last, weekday: weekday < 0 ? undefined : weekday };
  return { found: dayOfMonth(range, month, day ?? 1, on), hour };
}

/** "this friday", "weekend", "tomorrow", "end of the month", "christmas" */
function readNamed(text: string, range: DueRange): Found[] {
  const { now, first } = range;
  const plain = text.replace(/^(?:on|next|this|in|by|at) /, "").replace(/^the /, "");
  if (plain.length < 2) return [];
  const found: Found[] = [];

  if (plain.length > 2 && "tomorrow".startsWith(plain)) {
    found.push({ label: "Tomorrow", date: addDays(now, 1) });
  }
  if (["tmrw", "tmr", "tmw", "2moro"].includes(plain)) {
    found.push({ label: "Tomorrow", date: addDays(now, 1) });
  }
  if (plain === "today" || plain === "now") found.push({ label: "Today", date: now });
  if (plain === "tonight") found.push({ label: "Tonight", date: now });
  if (plain.length > 2 && "yesterday".startsWith(plain)) {
    found.push({ label: "Yesterday", date: addDays(now, -1) });
  }

  if (/^end of (?:the |this )?month$/.test(plain)) {
    found.push({ label: "End of the month", date: dayIn(now.getFullYear(), now.getMonth(), 31) });
  }
  if (/^end of next month$/.test(plain)) {
    const next = addMonths(now, 1);
    found.push({
      label: "End of next month",
      date: dayIn(next.getFullYear(), next.getMonth(), 31),
    });
  }
  if (/^end of (?:the |this )?year$/.test(plain)) {
    found.push({ label: "End of the year", date: new Date(now.getFullYear(), 11, 31) });
  }

  if (text.startsWith("next ")) {
    for (const { name, add } of UNITS) {
      if (name.startsWith(plain) && name !== "day") {
        found.push({ label: `Next ${name}`, date: add(now, 1) });
      }
    }
  }
  // "This friday" is the one coming up, even though it is too soon.
  const from = text.startsWith("this ") ? startOfDay(addDays(now, 1)) : first;
  const weekday = (index: number) => addDays(from, (index - from.getDay() + 7) % 7);
  for (const [index, name] of WEEKDAYS.entries()) {
    if (name.startsWith(plain)) {
      const label = text.startsWith("this ") ? `This ${capitalise(name)}` : capitalise(name);
      found.push({ label, date: weekday(index) });
    }
  }
  if (plain.length > 3 && "weekend".startsWith(plain)) {
    const label = text.startsWith("this ") ? "This weekend" : "The weekend";
    found.push({ label, date: weekday(6) });
  }

  const named = NAMED_DAYS.filter(({ match }) =>
    match.some((name) => name.startsWith(plain) || plain.startsWith(name)),
  );
  // "New years eve" also begins with "new year", so a whole name wins over part of one.
  const exact = named.filter(({ match }) => match.includes(plain)).slice(0, 1);
  for (const { label, on } of exact.length > 0 ? exact : named) {
    found.push({ label, date: nextYearly(on, range) });
  }
  return found;
}

/** Ways to finish a word that has only just been started, so typing never looks like a mistake. */
function completeWord(text: string, range: DueRange): Found[] {
  const { now } = range;
  if (!/^[a-z]+$/.test(text)) return [];
  if ("in".startsWith(text)) {
    return [
      { label: "In 2 weeks", date: addDays(now, 14) },
      { label: "In 6 weeks", date: addDays(now, 42) },
      { label: "In 2 months", date: addMonths(now, 2) },
    ];
  }
  const found: Found[] = [];
  if ("next".startsWith(text)) {
    found.push(
      { label: "Next week", date: addDays(now, 7) },
      { label: "Next month", date: addMonths(now, 1) },
      { label: "Next year", date: addMonths(now, 12) },
    );
  }
  if (text.length < 3) {
    for (const [index, name] of MONTHS.entries()) {
      if (name.toLowerCase().startsWith(text)) {
        found.push({
          label: `${name} 1`,
          date: nextYearly((year) => new Date(year, index, 1), range),
        });
      }
    }
  }
  return found;
}

/** Reads what someone typed as a day, best guess first. `time` is used when no time was typed. */
export function suggestDates(input: string, time: Date, range: DueRange): DateSuggestion[] {
  const text = input
    .replaceAll("\u00A0", " ")
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/ +/g, " ")
    .replace(/[\s,]+$/, "")
    .trim();
  if (!text) return [];
  const { rest: untrimmed, time: typed } = takeTime(text);
  const rest = untrimmed.replace(/[\s,]+$/, "").trim();
  // Only a time was typed, so it applies to the day already chosen.
  if (!rest && typed) {
    const date = withTime(time, typed);
    return [{ label: "Same day", date, status: dueStatus(date, range), timed: true }];
  }
  const { found: onCalendar, hour } = readCalendar(rest, range);
  const at = typed ?? (hour === undefined ? null : atTime(hour, 0));
  const found = [
    ...readDurations(rest, range),
    ...onCalendar,
    ...readNamed(rest, range),
    ...completeWord(rest, range),
  ];
  const seen = new Set<number>();
  const suggestions = found
    .map(({ label, date: day }) => {
      const wanted = withTime(startOfDay(day), at ?? time);
      // Without a time of its own, a day you can use always has a moment you can use.
      const date = at === null && dayStatus(day, range) === "ok" ? clampDue(wanted, range) : wanted;
      return { label, date, status: dueStatus(date, range), timed: at !== null };
    })
    .filter(({ date }) => {
      if (Number.isNaN(date.getTime()) || seen.has(date.getTime())) return false;
      seen.add(date.getTime());
      return true;
    });
  // Days you can't use are only worth showing when there is nothing better.
  const usable = suggestions.filter(({ status }) => status === "ok");
  return usable.length > 0 ? usable.slice(0, 4) : suggestions.slice(0, 1);
}

/** The nearest moment you can use, for when what was typed is outside the range. */
export function nearestTo({ date, status }: DateSuggestion, range: DueRange) {
  return clampDue(withTime(status === "late" ? range.last : range.first, date), range);
}
