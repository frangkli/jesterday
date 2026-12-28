import { expect, test } from "vite-plus/test";

import {
  formatAge,
  formatDay,
  formatDistance,
  formatLeft,
  formatLong,
  formatLongWait,
  formatTime,
  formatWeekday,
  monthFromNow,
} from "./dates.ts";

const plain = (text: string) => text.replaceAll("\u00A0", " ");
const now = new Date("2026-12-24T05:07:00Z");
const la = { now, timeZone: "America/Los_Angeles" };
const auckland = { now, timeZone: "Pacific/Auckland" };

test("the same moment is another day somewhere else", () => {
  expect(plain(formatWeekday(now, la))).toBe("Wed, Dec 23");
  expect(plain(formatWeekday(now, auckland))).toBe("Thu, Dec 24");
  expect(plain(formatLong(now, la))).toBe("Wednesday, December 23, 2026");
  expect(plain(formatTime(now, la))).toBe("9:07 PM");
  expect(plain(formatTime(new Date("2026-12-24T08:00:00Z"), la))).toBe("12:00 AM");
});

test("the year shows once it could be mistaken", () => {
  expect(plain(formatDay(new Date("2027-06-01T12:00:00Z"), la))).toBe("Jun 1");
  expect(plain(formatDay(new Date("2027-12-23T12:00:00Z"), la))).toBe("Dec 23, 2027");
});

test("ages count up to a week, then become a date", () => {
  const ago = (minutes: number) => plain(formatAge(new Date(+now - minutes * 60_000), la));
  expect([0.5, 4, 65, 60 * 25, 60 * 24 * 8].map(ago)).toEqual(["now", "4m", "1h", "1d", "Dec 15"]);
});

test("distances and what is left", () => {
  const away = (days: number) => plain(formatDistance(new Date(+now + days * 86_400_000), la));
  expect([7, 31, 42, 90, 365].map(away)).toEqual([
    "in 7 days",
    "in 1 month",
    "in 6 weeks",
    "in 3 months",
    "in 1 year",
  ]);
  const left = (minutes: number) => formatLeft(new Date(+now + minutes * 60_000), la);
  expect([1, 90, 60 * 49].map(left)).toEqual(["1 minute left", "1 hour left", "2 days left"]);
});

test("a long wait is said, and stays the same however long ago it ended", () => {
  const ago = (days: number) => new Date(+now - days * 86_400_000);
  expect(plain(formatLongWait(ago(185), ago(0), la)!)).toBe("6 months earlier");
  expect(plain(formatLongWait(ago(585), ago(400), la)!)).toBe("6 months earlier");
  expect(plain(formatLongWait(ago(366), ago(1), la)!)).toBe("1 year earlier");
  expect(formatLongWait(ago(31), ago(0), la)).toBeNull();
});

test("a month from now is counted where the reader is", () => {
  const in30 = (at: string, timeZone: string) =>
    monthFromNow({ now: new Date(at), timeZone }).toISOString();
  expect(in30("2026-12-24T05:07:00Z", "America/Los_Angeles")).toBe("2027-01-24T05:07:00.000Z");
  // Still January 30 in Los Angeles, and February has 28 days.
  expect(in30("2027-01-31T05:00:00Z", "America/Los_Angeles")).toBe("2027-03-01T05:00:00.000Z");
  // The clocks change in between, and the time on the wall stays.
  expect(in30("2027-02-20T20:00:00Z", "America/Los_Angeles")).toBe("2027-03-20T19:00:00.000Z");
  // They changed on the same day, some hours before or after the moment itself.
  expect(in30("2027-02-14T11:00:00Z", "America/Los_Angeles")).toBe("2027-03-14T10:00:00.000Z");
  expect(in30("2027-03-03T12:00:00Z", "Australia/Sydney")).toBe("2027-04-03T12:00:00.000Z");
});
