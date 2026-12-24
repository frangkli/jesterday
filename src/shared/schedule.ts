/** The rule that makes jesterday different: posts, quotes and reposts go out later, never now. */
const DAY = 86_400_000;
export const MIN_DELAY = 7 * DAY;
export const MAX_MONTHS = 18;

/** Same clock time `months` later, in this device's time zone. Jan 31 plus one month is Feb 28. */
export function addMonths(from: Date, months: number) {
  const due = new Date(from);
  due.setDate(1);
  due.setMonth(due.getMonth() + months);
  const lastDay = new Date(due.getFullYear(), due.getMonth() + 1, 0).getDate();
  due.setDate(Math.min(from.getDate(), lastDay));
  return due;
}

export const defaultDue = (now: Date) => addMonths(now, 1);

export type DueProblem = "TOO_SOON" | "TOO_FAR";
export const DUE_MESSAGES: Record<DueProblem, string> = {
  TOO_SOON: "Posts go out in a week at the soonest.",
  TOO_FAR: "Posts go out in 18 months at the latest.",
};

/**
 * `slack` is for the server only. It covers the time a request takes, a phone clock that is a little
 * off, and the hours that time zones and daylight saving move the 18 month limit.
 */
export function dueProblem(
  due: Date,
  now: Date,
  slack: "exact" | "server" = "exact",
): DueProblem | null {
  const server = slack === "server";
  if (due.getTime() < now.getTime() + MIN_DELAY - (server ? 5 * 60_000 : 0)) return "TOO_SOON";
  if (due.getTime() > addMonths(now, MAX_MONTHS).getTime() + (server ? DAY : 0)) return "TOO_FAR";
  return null;
}
