import { parseEntities } from "./text.ts";

/** Something to look for, or to leave out when it has a minus. */
export interface Term {
  value: string;
  without: boolean;
}

/** What someone looks for, taken apart. The server finds it, and pages mark the words. */
export interface Query {
  /** Handles after `from:`, and after `to:` for whom a reply answers. */
  from: Term[];
  to: Term[];
  tags: Term[];
  filters: Term[];
  /** At least this many likes. */
  likes: number;
  /** Days such as `2026-12-24`: from the first on, and before the second. */
  since: string | null;
  until: string | null;
  /** The day or month it was written, as its first day and the one after its last. */
  written: { from: string; until: string } | null;
  /** Everything else: words, "exact phrases", -without and OR. */
  words: string[];
  /** Those of the words that look like one of the above and are none, such as `filter:images`. */
  unknown: string[];
}

const FILTERS = new Set(["follows", "media", "replies"]);

/** The day, unless there is no such day. */
function dayIn(text: string) {
  const isDay = /^[12]\d{3}-\d\d-\d\d$/.test(text);
  const time = isDay ? Date.parse(`${text}T00:00Z`) : Number.NaN;
  // February 30 would be read as March 2.
  return time && new Date(time).toISOString().startsWith(text) ? text : null;
}

/** `2026-02-14`, or the whole month for `2026-02`. */
function daysIn(text: string) {
  const isMonth = /^\d{4}-\d\d$/.test(text);
  const from = dayIn(isMonth ? `${text}-01` : text);
  if (!from) return null;
  const next = new Date(from);
  if (isMonth) next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCDate(next.getUTCDate() + 1);
  return { from, until: next.toISOString().slice(0, 10) };
}

export function parseQuery(typed: string): Query {
  const query: Query = {
    from: [],
    to: [],
    tags: [],
    filters: [],
    likes: 0,
    since: null,
    until: null,
    written: null,
    words: [],
    unknown: [],
  };
  /** Returns false when it is not one of ours, or makes no sense. */
  const takeIn = (name: string, value: string, without: boolean) => {
    const handle = /^@?(\w+)$/.exec(value)?.[1]?.toLowerCase();
    const day = without ? null : dayIn(value);
    switch (name) {
      case "from":
      case "to":
        return handle !== undefined && query[name].push({ value: handle, without });
      case "filter":
        return FILTERS.has(value) && query.filters.push({ value, without });
      case "min_faves":
        if (without || !/^\d{1,9}$/.test(value)) return false;
        query.likes = Number(value);
        return true;
      case "since":
      case "until":
        if (day) query[name] = day;
        return day !== null;
      case "written": {
        const days = without ? null : daysIn(value);
        if (days) query.written = days;
        return days !== null;
      }
      default:
        return false;
    }
  };
  for (const token of typed.match(/-?"[^"]*"?|[^\s"]+/g) ?? []) {
    const without = token.startsWith("-");
    const [, name, value] = /^-?([a-z_]+):(.+)$/i.exec(token) ?? [];
    const tag = /^-?#/.test(token) && parseEntities(token.replace("-", ""))[0];
    if (name && value && takeIn(name.toLowerCase(), value.toLowerCase(), without)) continue;
    if (tag && tag.type === "hashtag") {
      query.tags.push({ value: tag.value.toLowerCase(), without });
      continue;
    }
    query.words.push(token);
    if (name && value && !value.startsWith("//")) query.unknown.push(token);
  }
  return query;
}

/** Scripts that put no space between words, one letter with its marks at a time. */
const UNSPACED =
  /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}]\p{M}*/gu;
export const isUnspaced = (text: string) => text.search(UNSPACED) >= 0;

/** Puts them there after every letter, so that search finds any part of such a text. */
export const spaceOut = (text: string) => text.replaceAll(UNSPACED, "$& ");
