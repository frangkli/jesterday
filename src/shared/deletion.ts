const DAY = 86_400_000;

/** "today", "yesterday" or "on Dec 20", counted in calendar days where the reader is. */
export function dayPhrase(date: Date, now: Date, timeZone: string) {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }); // 2026-12-20
  const [day, today] = [format.format(date), format.format(now)];
  const ago = Math.round((Date.parse(today) - Date.parse(day)) / DAY);
  if (ago === 0) return "today";
  if (ago === 1) return "yesterday";
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return `on ${new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", year }).format(date)}`;
}

interface Deletion {
  what: "post" | "repost";
  count: number;
  wasLive: boolean;
}

/** What a feed says after someone's name. It tells that something is missing, never what it was. */
export function deletionText({ what, count, wasLive }: Deletion, day: string) {
  const things = count === 1 ? "something" : `${count} things`;
  const verb = count === 1 ? "was" : "were";
  if (wasLive) return `deleted ${things} that ${verb} ${what}ed ${day}.`;
  return `${what}ed but deleted ${things} that ${verb} supposed to be ${what}ed ${day}.`;
}
