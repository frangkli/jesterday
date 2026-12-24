import { afterEach, expect, test } from "vite-plus/test";

import {
  addMonths,
  defaultDue,
  DUE_MESSAGES,
  dueProblem,
  latestDue,
  MAX_MONTHS,
  soonestDue,
} from "./schedule.ts";

const HOUR = 3_600_000;
const home = process.env.TZ;
afterEach(() => {
  if (home === undefined) delete process.env.TZ;
  else process.env.TZ = home;
});
const later = (date: Date, ms: number) => new Date(date.getTime() + ms);

test("one month later keeps the clock time, and Jan 31 becomes Feb 28", () => {
  process.env.TZ = "America/Los_Angeles";
  expect(defaultDue(new Date(2026, 11, 23, 21, 7))).toEqual(new Date(2027, 0, 23, 21, 7));
  expect(defaultDue(new Date(2027, 0, 31, 9))).toEqual(new Date(2027, 1, 28, 9));
  expect(defaultDue(new Date(2028, 0, 31, 9))).toEqual(new Date(2028, 1, 29, 9));
  expect(addMonths(new Date(2027, 7, 31, 9), MAX_MONTHS)).toEqual(new Date(2029, 1, 28, 9));
  // Across the spring clock change it is still 9:00 on the wall.
  expect(defaultDue(new Date(2027, 1, 20, 9))).toEqual(new Date(2027, 2, 20, 9));
  // 2:30 does not exist on March 14, 2027.
  expect(defaultDue(new Date(2027, 1, 14, 2, 30))).toEqual(new Date(2027, 2, 14, 3, 30));
});

test("a week at the soonest, 18 months at the latest", () => {
  const now = new Date(2026, 11, 23, 21, 7);
  expect(dueProblem(soonestDue(now), now)).toBeNull();
  expect(dueProblem(later(soonestDue(now), -1), now)).toBe("TOO_SOON");
  expect(dueProblem(latestDue(now), now)).toBeNull();
  expect(dueProblem(later(latestDue(now), 1), now)).toBe("TOO_FAR");
  expect(DUE_MESSAGES.TOO_FAR).toContain(String(MAX_MONTHS));
});

test("a week keeps the clock time when the clocks change", () => {
  process.env.TZ = "America/Los_Angeles";
  const [spring, autumn] = [new Date(2027, 2, 10, 9), new Date(2027, 10, 3, 9)];
  expect(soonestDue(spring).getTime() - spring.getTime()).toBe(167 * HOUR);
  expect(soonestDue(autumn).getTime() - autumn.getTime()).toBe(169 * HOUR);
});

test("the server takes whatever the rule allows where someone is, and little more", () => {
  const moments = Array.from(
    { length: 24 * 366 },
    (_, hour) => new Date(Date.UTC(2027, 0, 1, hour, 30)),
  );
  for (const zone of [
    "Pacific/Kiritimati", // UTC+14
    "Pacific/Auckland",
    "Australia/Lord_Howe", // Moves its clocks by half an hour.
    "Asia/Kolkata",
    "Antarctica/Troll", // Moves them by two hours.
    "Europe/Berlin",
    "America/Los_Angeles",
    "Pacific/Pago_Pago", // UTC-11
  ]) {
    process.env.TZ = zone;
    const chosen = moments.map((now) => ({ now, soon: soonestDue(now), far: latestDue(now) }));
    process.env.TZ = "UTC";
    const refused = chosen.filter(
      ({ now, soon, far }) => dueProblem(soon, now, "server") ?? dueProblem(far, now, "server"),
    );
    expect([zone, refused]).toEqual([zone, []]);
  }
  const now = new Date("2027-06-15T12:00:00Z");
  expect(dueProblem(later(now, (7 * 24 - 3) * HOUR), now, "server")).toBe("TOO_SOON");
  expect(dueProblem(later(latestDue(now), 5 * 24 * HOUR), now, "server")).toBe("TOO_FAR");
});
