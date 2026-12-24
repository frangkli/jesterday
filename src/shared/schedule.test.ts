import { expect, test } from "vite-plus/test";

import { addMonths, defaultDue, dueProblem, MIN_DELAY } from "./schedule.ts";

test("one month later keeps the clock time, and Jan 31 becomes Feb 28", () => {
  expect(defaultDue(new Date(2026, 11, 23, 21, 7))).toEqual(new Date(2027, 0, 23, 21, 7));
  expect(defaultDue(new Date(2027, 0, 31, 9))).toEqual(new Date(2027, 1, 28, 9));
  // Across the spring clock change it is still 9:00 on the wall.
  expect(defaultDue(new Date(2027, 1, 20, 9)).getHours()).toBe(9);
});

test("a week at the soonest, 18 months at the latest", () => {
  const now = new Date(2026, 11, 23, 21, 7);
  expect(dueProblem(new Date(now.getTime() + MIN_DELAY), now)).toBeNull();
  expect(dueProblem(new Date(now.getTime() + MIN_DELAY - 1), now)).toBe("TOO_SOON");
  expect(dueProblem(new Date(now.getTime() + MIN_DELAY - 1), now, "server")).toBeNull();
  expect(dueProblem(addMonths(now, 18), now)).toBeNull();
  expect(dueProblem(new Date(addMonths(now, 18).getTime() + 1), now)).toBe("TOO_FAR");
});
