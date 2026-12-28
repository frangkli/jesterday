import { type RawBuilder, sql } from "kysely";

import type { FeedPage, Trend } from "#/shared/contract.ts";
import { isUnspaced, parseQuery, type Query, spaceOut, type Term } from "#/shared/search.ts";

import type { Database } from "../db.ts";
import { exact, readCursor, writeCursor } from "../page.ts";
import { notBlocked, type Viewer } from "../people/read.ts";
import { oneLine } from "../text.ts";
import { type Line, lineColumns, lineTables, toRows } from "./lines.ts";
import type { Reader } from "./rules.ts";

const PAGE = 20;
/** "Top" and `findTags` look at this many, the latest that match. A common word matches far more. */
const POOL = 1000;
const TRENDS = 10;
const FOUND = 8;

/** What search finds a text by. */
export const searchable = (text: string) => sql<string>`to_tsvector('plain', ${spaceOut(text)})`;

/** For `websearch_to_tsquery`: it knows "exact phrases", -without and OR, and takes any text. */
const inSearch = (word: string) => {
  // Only OR in capitals means either, as in "now or never".
  if (word === "or") return '"or"';
  if (!isUnspaced(word)) return word;
  const letters = spaceOut(word.replace(/^-/, "").replaceAll('"', ""));
  return `${word.startsWith("-") ? "-" : ""}"${letters}"`;
};

const unless = ({ without }: Term) => (without ? sql`NOT` : sql``);

function matches(query: Query, { viewer, timeZone }: Reader) {
  const { from, to, tags, filters, likes, since, until, written, words } = query;
  const start = (day: string) => sql`(${day}::timestamp AT TIME ZONE ${timeZone})`;
  const isBy = (author: RawBuilder<unknown>, handle: string) => sql`EXISTS (
    SELECT FROM users WHERE lower(handle) = ${handle} AND id = ${author}
  )`;
  const named: Record<string, RawBuilder<unknown>> = {
    follows: sql`EXISTS (
      SELECT FROM follows WHERE follower_id = ${viewer} AND followed_id = event.author_id
    )`,
    media: sql`event.has_media`,
    replies: sql`event.kind = 'reply'`,
  };
  const rules = [
    sql`event.published_at IS NOT NULL AND event.deleted_at IS NULL`,
    // Replies don't wait, so they are only found by whoever asks for them.
    sql`event.kind = ${wantsReplies(query) ? "reply" : "post"}`,
    notBlocked(viewer, "event.authorId"),
    ...(words.length > 0
      ? [sql`event.search @@ websearch_to_tsquery('plain', ${words.map(inSearch).join(" ")})`]
      : []),
    ...tags.map(
      (tag) => sql`${unless(tag)} EXISTS (
        SELECT FROM hashtags WHERE tag = ${tag.value} AND post_id = event.id
      )`,
    ),
    ...from.map(
      (person) => sql`${unless(person)} ${isBy(sql.ref("event.authorId"), person.value)}`,
    ),
    ...to.map(
      (person) => sql`${unless(person)} EXISTS (
        SELECT FROM posts parent
        WHERE parent.id = event.parent_id AND ${isBy(sql.ref("parent.authorId"), person.value)}
      )`,
    ),
    ...filters.map((filter) => sql`${unless(filter)} ${named[filter.value]}`),
    ...(likes > 0 ? [sql`event.likes >= ${likes}`] : []),
    ...(since ? [sql`event.published_at >= ${start(since)}`] : []),
    ...(until ? [sql`event.published_at < ${start(until)}`] : []),
    ...(written
      ? [
          sql`event.written_at >= ${start(written.from)} AND event.written_at < ${start(written.until)}`,
        ]
      : []),
  ];
  return sql`(${sql.join(rules, sql` AND `)})`;
}

const wantsReplies = ({ to, filters }: Query) =>
  to.some(({ without }) => !without) ||
  filters.some(({ value, without }) => value === "replies" && !without);

interface Search {
  q: string;
  sort: "top" | "latest" | "media";
  cursor?: string | undefined;
  timeZone?: string;
}

/**
 * "Latest" and "media" are in the order of time. In "top" a post counts as a month younger each
 * time its likes double.
 */
export async function searchPosts(
  db: Database,
  viewer: Viewer,
  { q, sort, cursor, timeZone = "UTC" }: Search,
): Promise<FeedPage> {
  const asOf = new Date().toISOString();
  const query = parseQuery(oneLine(q));
  const asksNothing = Object.values(query).every(
    (part) => !part || (Array.isArray(part) && !part[0]),
  );
  if (asksNothing) return { rows: [], next: null, asOf };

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
    rows: await toRows(db, reader, shown, {
      isWhole: sort === "media",
      withParents: wantsReplies(query),
    }),
    next: lines.length > PAGE && last ? writeCursor({ at: last.rank, id: last.id }) : null,
    asOf,
  };
}

/** For `#` while writing. A single letter begins half of all tags, so only the latest are counted. */
export async function findTags(db: Database, viewer: Viewer, typed: string): Promise<Trend[]> {
  const start = oneLine(typed).replace(/^#/, "").toLowerCase();
  if (!start) return [];
  const { rows } = await sql<Trend>`
    SELECT mode() WITHIN GROUP (ORDER BY shown_as) AS tag, count(*)::int AS posts
    FROM (
      SELECT * FROM hashtags
      WHERE tag LIKE ${`${start.replaceAll(/[\\%_]/g, "\\$&")}%`}
        AND ${notBlocked(viewer, "hashtags.authorId")}
      ORDER BY published_at DESC LIMIT ${POOL}
    ) hashtags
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
