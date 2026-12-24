import { describe, expect, it } from "vite-plus/test";

import { addMonths } from "#/shared/schedule.ts";

import { formatTime, formatWeekday } from "./dates.ts";
import { dueRange } from "./days.ts";
import { couldBeTime, nearestTo, parseTime, suggestDates } from "./parse-date.ts";

const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
const clock = { now: new Date(2026, 11, 23, 21, 7), timeZone };

/** The first suggestion, as "Sat, Jan 23 9:00 PM", with a mark on days that can't be used. */
function read(text: string) {
  const [best] = suggestDates(text, addMonths(clock.now, 1), dueRange(clock.now));
  if (!best) return null;
  const day = formatWeekday(best.date, clock).replaceAll("\u00A0", " ");
  const time = best.timed ? ` ${formatTime(best.date, clock).replaceAll("\u00A0", " ")}` : "";
  return `${day}${time}${best.status === "ok" ? "" : ` (${best.status})`}`;
}

describe("suggestDates", () => {
  it.each([
    // Lengths of time
    ["3 weeks", "Wed, Jan 13"],
    ["2 weeks", "Wed, Jan 6"],
    ["in 6 weeks", "Wed, Feb 3"],
    ["6mo", "Wed, Jun 23"],
    ["5 months", "Sun, May 23"],
    ["3", "Tue, Mar 23"],
    ["1", "Wed, Dec 30"],
    ["2 weeks from today", "Wed, Jan 6"],
    ["a month and a half", "Sun, Feb 7"],
    ["half a year", "Wed, Jun 23"],
    ["a year and a half", "Fri, Jun 23, 2028"],
    ["a couple of weeks", "Wed, Jan 6"],
    ["3 weeks 2 days", "Fri, Jan 15"],
    ["in 2 months and a week", "Tue, Mar 2"],
    ["1000 days", "Tue, Sep 18, 2029 (late)"],
    ["in 2 years", "Sat, Dec 23, 2028 (late)"],
    // Its own format, and the ways people write a day
    ["sat, jan 23", "Sat, Jan 23"],
    ["sat jan 23", "Sat, Jan 23"],
    ["Sat, Jan\u00A023, 9\u00A0AM", "Sat, Jan 23 9:00 AM"],
    ["jan 23, 9pm", "Sat, Jan 23 9:00 PM"],
    ["jan 23 9", "Sat, Jan 23 9:00 AM"],
    ["jan 23 27", "Sat, Jan 23"],
    ["1/23", "Sat, Jan 23"],
    ["23/1", "Sat, Jan 23"],
    ["2027-04-02", "Fri, Apr 2"],
    ["the 5th", "Tue, Jan 5"],
    ["4th of july", "Sun, Jul 4"],
    ["end of march", "Wed, Mar 31"],
    ["mid march", "Mon, Mar 15"],
    ["last day of february", "Sun, Feb 28"],
    ["last day of march", "Wed, Mar 31"],
    ["first of may", "Sat, May 1"],
    ["feb 29", "Tue, Feb 29, 2028"],
    ["feb 30", "Sun, Feb 28"],
    ["sun jan 23", "Sat, Jan 23"],
    // Days with a name
    ["new years eve", "Thu, Dec 31"],
    ["new year", "Fri, Jan 1"],
    ["easter", "Sun, Mar 28"],
    ["next summer at 9:30 pm", "Mon, Jun 21 9:30 PM"],
    ["friday", "Fri, Jan 1"],
    ["weekend", "Sat, Jan 2"],
    // Too soon, but understood
    ["this friday", "Fri, Dec 25 (soon)"],
    ["tomorrow", "Thu, Dec 24 (soon)"],
    ["tmrw", "Thu, Dec 24 (soon)"],
    ["tonight", "Wed, Dec 23 (soon)"],
    ["yesterday", "Tue, Dec 22 (soon)"],
    ["june 24 2028", "Sat, Jun 24, 2028 (late)"],
    // A week from now to the minute, and no sooner
    ["dec 30 9:07pm", "Wed, Dec 30 9:07 PM"],
    ["dec 30 9am", "Wed, Dec 30 9:00 AM (soon)"],
  ])("reads %s", (text, expected) => {
    expect(read(text)).toBe(expected);
  });

  it.each(["jan 32", "banana", "jan 23 25", "0 weeks", "13/13", "2027", "3 weeks 2"])(
    "does not guess at %s",
    (text) => {
      expect(read(text)).toBeNull();
    },
  );

  it("offers months before weeks for a bare 3", () => {
    expect(
      suggestDates("3", addMonths(clock.now, 1), dueRange(clock.now)).map(({ label }) => label),
    ).toEqual(["3 months", "3 weeks"]);
  });
});

it("moves the time along on the first day, when nobody named one", () => {
  const nine = new Date(2027, 0, 23, 9);
  const [day] = suggestDates("dec 30", nine, dueRange(clock.now));
  expect(day?.date).toEqual(new Date(2026, 11, 30, 21, 7));
  const [soon] = suggestDates("tomorrow", nine, dueRange(clock.now));
  expect(soon && nearestTo(soon, dueRange(clock.now))).toEqual(new Date(2026, 11, 30, 21, 7));
});

describe("a date that fits another year better", () => {
  const labels = (text: string) =>
    suggestDates(text, addMonths(clock.now, 1), dueRange(clock.now)).map(({ label }) => label);

  it("moves on to the next February 29, with the day before March second", () => {
    expect(labels("feb 29")).toEqual(["February 29, 2028", "February 28"]);
  });

  it("offers the year in which that date is the weekday that was typed", () => {
    expect(labels("sun jan 23")).toEqual(["January 23", "January 23, 2028"]);
    expect(labels("sat jan 23")).toEqual(["January 23"]);
  });
});

describe("parseTime", () => {
  it.each([
    ["9", "9:00 AM"],
    ["9pm", "9:00 PM"],
    ["9:7", "9:07 AM"],
    ["930pm", "9:30 PM"],
    ["7 in the morning", "7:00 AM"],
    ["noon", "12:00 PM"],
  ])("reads %s", (text, expected) => {
    const time = parseTime(text);
    expect(time && formatTime(time, clock).replaceAll("\u00A0", " ")).toBe(expected);
  });

  it.each(["25", "banana", "9 tomorrow"])("rejects %s", (text) => {
    expect(parseTime(text)).toBeNull();
    expect(couldBeTime(text)).toBe(false);
  });
});
