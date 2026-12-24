/** The rule that makes jesterday different: posts, quotes and reposts go out later, never now. */
export const MIN_DAYS = 7;
export const MAX_MONTHS = 18;

/** Same clock time `months` later, in this device's time zone. Jan 31 plus one month is Feb 28. */
export function addMonths(from: Date, months: number) {
  const [year, month] = [from.getFullYear(), from.getMonth() + months];
  const lastDay = new Date(year, month + 1, 0).getDate();
  return sameTime(from, year, month, Math.min(from.getDate(), lastDay));
}

const sameTime = (time: Date, year: number, month: number, day: number) =>
  new Date(
    year,
    month,
    day,
    time.getHours(),
    time.getMinutes(),
    time.getSeconds(),
    time.getMilliseconds(),
  );

export const defaultDue = (now: Date) => addMonths(now, 1);
/** Same clock time a week later, which is 167 hours when the clocks go forward in between. */
export const soonestDue = (now: Date) =>
  sameTime(now, now.getFullYear(), now.getMonth(), now.getDate() + MIN_DAYS);
export const latestDue = (now: Date) => addMonths(now, MAX_MONTHS);

export type DueProblem = "TOO_SOON" | "TOO_FAR";
export const DUE_MESSAGES: Record<DueProblem, string> = {
  TOO_SOON: "Posts go out in a week at the soonest.",
  TOO_FAR: "Posts go out in 18 months at the latest.",
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/**
 * The server does not know where someone is. For them a week can be two hours shorter, when the
 * clocks go forward, and 18 months three days longer, when the date is another one there: from
 * Feb 28 they end on Aug 28, and from Mar 1 on Sep 1. The rest is for the time a request takes and
 * for clocks that are a little off.
 */
const SLACK = {
  exact: { soon: 0, far: 0 },
  server: { soon: 125 * MINUTE, far: 4 * DAY },
};

export function dueProblem(
  due: Date,
  now: Date,
  slack: keyof typeof SLACK = "exact",
): DueProblem | null {
  const { soon, far } = SLACK[slack];
  if (due.getTime() < soonestDue(now).getTime() - soon) return "TOO_SOON";
  if (due.getTime() > latestDue(now).getTime() + far) return "TOO_FAR";
  return null;
}
