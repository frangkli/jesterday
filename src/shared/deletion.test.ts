import { expect, test } from "vite-plus/test";

import { dayPhrase, deletionText } from "./deletion.ts";

const LA = "America/Los_Angeles";
const now = new Date("2026-12-24T19:00:00Z"); // 11 in the morning in Los Angeles.

test("counts calendar days where the reader is", () => {
  expect(dayPhrase(new Date("2026-12-24T09:00:00Z"), now, LA)).toBe("today");
  expect(dayPhrase(new Date("2026-12-24T07:00:00Z"), now, LA)).toBe("yesterday"); // 11 at night.
  expect(dayPhrase(new Date("2026-12-24T07:00:00Z"), now, "UTC")).toBe("today");
  expect(dayPhrase(new Date("2026-12-20T19:00:00Z"), now, LA)).toBe("on Dec 20");
  expect(dayPhrase(new Date("2025-12-20T19:00:00Z"), now, LA)).toBe("on Dec 20, 2025");
});

test("says that something is missing, not what", () => {
  const before = { what: "post", count: 1, wasLive: false } as const;
  expect(deletionText(before, "today")).toBe(
    "posted but deleted something that was supposed to be posted today.",
  );
  expect(deletionText({ ...before, what: "repost" }, "yesterday")).toBe(
    "reposted but deleted something that was supposed to be reposted yesterday.",
  );
  expect(deletionText({ ...before, count: 3 }, "today")).toBe(
    "posted but deleted 3 things that were supposed to be posted today.",
  );
  expect(deletionText({ ...before, wasLive: true }, "on Dec 20")).toBe(
    "deleted something that was posted on Dec 20.",
  );
});
