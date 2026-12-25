import { sql } from "kysely";

import type { FeedPage, Trend } from "#/shared/contract.ts";
import { parseEntities } from "#/shared/text.ts";

import type { Database } from "../db.ts";
import { exact, readCursor, writeCursor } from "../page.ts";
import { notBlocked, type Viewer } from "../people/read.ts";
import { oneLine } from "../text.ts";
import { type Line, lineColumns, lineTables, toRows } from "./lines.ts";
import type { Reader } from "./rules.ts";

const PAGE = 20;
/** "Top" looks at this many, the latest that match. A common word matches far more. */
const POOL = 1000;
const TRENDS = 10;
const FOUND = 8;

interface Term {
  value: string;
  without: boolean;
}

interface Query {
  /** Handles after `from:`. */
  from: Term[];
  tags: Term[];
  /** Only by people the reader follows. */
  follows: boolean;
  /** Days such as `2026-12-24`: from the first on, and before the second. */
  since: string | null;
  until: string | null;
  /** The rest, for `websearch_to_tsquery`: it knows "exact phrases" and -without, and takes any text. */
  words: string;
}

/** The day in `since:2026-12-24`, unless there is no such day. */
function dayAfter(word: string, token: string) {
  const day = new RegExp(`^${word}:([12]\\d{3}-\\d\\d-\\d\\d)$`, "i").exec(token)?.[1];
  const time = Date.parse(`${day}T00:00Z`);
  return day && time && new Date(time).toISOString().startsWith(day) ? day : null;
}

export function parseQuery(typed: string): Query {
  const query: Query = { from: [], tags: [], follows: false, since: null, until: null, words: "" };
  const words: string[] = [];
  for (const token of oneLine(typed).match(/-?"[^"]*"?|[^\s"]+/g) ?? []) {
    const without = token.startsWith("-");
    const handle = /^-?from:@?(\w+)$/i.exec(token)?.[1];
    const tag = /^-?#/.test(token) && parseEntities(token.replace("-", ""))[0];
    const since = dayAfter("since", token);
    const until = dayAfter("until", token);
    if (handle) query.from.push({ value: handle.toLowerCase(), without });
    else if (since) query.since = since;
    else if (until) query.until = until;
    else if (token === "filter:follows") query.follows = true;
    else if (tag && tag.type === "hashtag")
      query.tags.push({ value: tag.value.toLowerCase(), without });
    // Only OR in capitals means either, as in "now or never".
    else words.push(token === "or" ? '"or"' : token);
  }
  query.words = words.join(" ");
  return query;
}

const unless = ({ without }: Term) => (without ? sql`NOT` : sql``);

function matches(
  { from, tags, follows, since, until, words }: Query,
  { viewer, timeZone }: Reader,
) {
  const start = (day: string) => sql`(${day}::timestamp AT TIME ZONE ${timeZone})`;
  const wanted = sql`websearch_to_tsquery('simple', ${words})`;
  const rules = [
    sql`event.published_at IS NOT NULL AND event.deleted_at IS NULL AND event.kind = 'post'`,
    notBlocked(viewer, "event.authorId"),
    ...(words ? [sql`event.search @@ ${wanted}`] : []),
    ...tags.map(
      (tag) => sql`${unless(tag)} EXISTS (
        SELECT FROM hashtags WHERE tag = ${tag.value} AND post_id = event.id
      )`,
    ),
    ...from.map(
      (person) => sql`${unless(person)} EXISTS (
        SELECT FROM users WHERE lower(handle) = ${person.value} AND id = event.author_id
      )`,
    ),
    ...(follows
      ? [
          sql`EXISTS (
            SELECT FROM follows WHERE follower_id = ${viewer} AND followed_id = event.author_id
          )`,
        ]
      : []),
    ...(since ? [sql`event.published_at >= ${start(since)}`] : []),
    ...(until ? [sql`event.published_at < ${start(until)}`] : []),
  ];
  return sql`(${sql.join(rules, sql` AND `)})`;
}

interface Search {
  q: string;
  sort: "top" | "latest" | "media";
  cursor?: string | undefined;
  timeZone?: string;
}

/**
 * "Latest" and "media" are in the order of time. In "top" a post counts as a month younger each
 * time its likes double. Replies are not found, for the same reason that they have no row in a home
 * feed: they don't wait.
 */
export async function searchPosts(
  db: Database,
  viewer: Viewer,
  { q, sort, cursor, timeZone = "UTC" }: Search,
): Promise<FeedPage> {
  const asOf = new Date().toISOString();
  const query = parseQuery(q);
  const { from, tags, ...rest } = query;
  if (from.length === 0 && tags.length === 0 && !Object.values(rest).some(Boolean))
    return { rows: [], next: null, asOf };

  const reader: Reader = { viewer, mutedWords: null, timeZone };
  const after = readCursor(cursor);
  // A tag keeps its posts in the order of time, so a popular one is as quick as a rare one.
  const tag = query.tags.find((term) => !term.without);
  query.tags = query.tags.filter((term) => term !== tag);
  const time = sql.ref(tag ? "tagged.publishedAt" : "event.publishedAt");
  const place =
    sort === "top"
      ? // `hot` is 90 minutes later for each doubling, and a month has 480 times that.
        sql`${time} + 480 * (event.hot - event.published_at AT TIME ZONE 'UTC')`
      : time;
  const { rows: lines } = await sql<Line>`
    WITH matching AS MATERIALIZED (
      SELECT event.id, ${place} AS place
      FROM ${tag ? sql`hashtags tagged JOIN posts event ON event.id = tagged.post_id` : sql`posts event`}
      WHERE ${tag ? sql`tagged.tag = ${tag.value}` : sql`true`} AND ${matches(query, reader)}
        AND ${sort === "media" ? sql`event.has_media` : sql`true`}
        AND ${after && sort !== "top" ? sql`(${time}, event.id) < (${after.at}, ${after.id})` : sql`true`}
      ORDER BY ${time} DESC, event.id DESC
      LIMIT ${sort === "top" ? POOL : PAGE + 1}
    ), page AS MATERIALIZED (
      SELECT * FROM matching
      WHERE ${after ? sql`(place, id) < (${after.at}, ${after.id})` : sql`true`}
      ORDER BY place DESC, id DESC
      LIMIT ${PAGE + 1}
    )
    SELECT ${lineColumns("infinity", timeZone)}, ${exact("place")} AS rank
    FROM page JOIN (${lineTables}) ON event.id = page.id
    ORDER BY place DESC, event.id DESC
  `.execute(db);
  const shown = lines.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    rows: await toRows(db, reader, shown, { isWhole: sort === "media" }),
    next: lines.length > PAGE && last ? writeCursor({ at: last.rank, id: last.id }) : null,
    asOf,
  };
}

/** For `#` while writing. */
export async function findTags(db: Database, viewer: Viewer, typed: string): Promise<Trend[]> {
  const start = oneLine(typed).replace(/^#/, "").toLowerCase();
  if (!start) return [];
  const { rows } = await sql<Trend>`
    SELECT mode() WITHIN GROUP (ORDER BY shown_as) AS tag, count(*)::int AS posts
    FROM hashtags
    WHERE tag LIKE ${`${start.replaceAll(/[\\%_]/g, "\\$&")}%`}
      AND ${notBlocked(viewer, "hashtags.authorId")}
    GROUP BY hashtags.tag
    ORDER BY count(*) DESC, max(published_at) DESC, hashtags.tag
    LIMIT ${FOUND}
  `.execute(db);
  return rows;
}

/** The tags used by the most different people this week. One post alone is not popular. */
export async function listTrends(db: Database, viewer: Viewer): Promise<Trend[]> {
  const { rows } = await sql<Trend>`
    SELECT mode() WITHIN GROUP (ORDER BY shown_as) AS tag, count(*)::int AS posts
    FROM hashtags
    WHERE published_at > now() - interval '7 days' AND ${notBlocked(viewer, "hashtags.authorId")}
    GROUP BY hashtags.tag HAVING count(*) > 1
    ORDER BY count(DISTINCT author_id) DESC, count(*) DESC, max(published_at) DESC, hashtags.tag
    LIMIT ${TRENDS}
  `.execute(db);
  return rows;
}
