import { sql } from "kysely";

import type { FeedPage, Trend } from "#/shared/contract.ts";
import { parseEntities } from "#/shared/text.ts";

import { type Database, exact, readCursor, writeCursor } from "../db.ts";
import { notBlocked, type Viewer } from "../people/read.ts";
import { type Line, lineColumns, lineTables, toRows } from "./lines.ts";

const PAGE = 20;
/** "Top" looks at this many, the latest that match. A common word matches far more. */
const POOL = 2000;
const TRENDS = 10;

interface Term {
  value: string;
  without: boolean;
}

interface Query {
  /** Handles after `from:`. */
  from: Term[];
  tags: Term[];
  /** The rest, for `websearch_to_tsquery`: it knows "exact phrases" and -without, and takes any text. */
  words: string;
}

export function parseQuery(typed: string): Query {
  const query: Query = { from: [], tags: [], words: "" };
  const words: string[] = [];
  for (const token of typed.replaceAll("\0", " ").match(/-?"[^"]*"?|[^\s"]+/g) ?? []) {
    const without = token.startsWith("-");
    const handle = /^-?from:@?(\w+)$/i.exec(token)?.[1];
    const tag = /^-?#/.test(token) && parseEntities(token.replace("-", ""))[0];
    if (handle) query.from.push({ value: handle.toLowerCase(), without });
    else if (tag && tag.type === "hashtag")
      query.tags.push({ value: tag.value.toLowerCase(), without });
    // Only OR in capitals means either, as in "now or never".
    else words.push(token === "or" ? '"or"' : token);
  }
  query.words = words.join(" ");
  return query;
}

const unless = ({ without }: Term) => (without ? sql`NOT` : sql``);

function matches({ from, tags, words }: Query, viewer: Viewer) {
  const wanted = sql`websearch_to_tsquery('simple', ${words})`;
  const rules = [
    sql`event.published_at IS NOT NULL AND event.deleted_at IS NULL AND event.kind <> 'repost'`,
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
  ];
  return sql`(${sql.join(rules, sql` AND `)})`;
}

/**
 * "Latest" and "media" are in the order of time. In "top" a post counts as a month younger each
 * time its likes double. Finds replies too. Only what is out has `search`, so nothing that waits
 * can be found, by its author neither.
 */
export async function searchPosts(
  db: Database,
  viewer: Viewer,
  { q, sort, cursor }: { q: string; sort: "top" | "latest" | "media"; cursor?: string | undefined },
): Promise<FeedPage> {
  const asOf = new Date().toISOString();
  const query = parseQuery(q);
  if (!query.words && query.tags.length === 0 && query.from.length === 0)
    return { rows: [], next: null, asOf };

  const after = readCursor(cursor);
  const place =
    sort === "top"
      ? // `hot` is six hours later for each doubling, and a month has 120 times that.
        sql`event.published_at + 120 * (event.hot - event.published_at AT TIME ZONE 'UTC')`
      : sql`event.published_at`;
  const { rows: lines } = await sql<Line>`
    WITH matching AS MATERIALIZED (
      SELECT event.id, ${place} AS place FROM posts event
      WHERE ${matches(query, viewer)}
        AND ${sort === "media" ? sql`event.has_media` : sql`true`}
        AND ${after && sort !== "top" ? sql`(event.published_at, event.id) < (${after.at}, ${after.id})` : sql`true`}
      ORDER BY event.published_at DESC, event.id DESC
      LIMIT ${sort === "top" ? POOL : PAGE + 1}
    )
    SELECT ${lineColumns("infinity")}, ${exact("place")} AS rank
    FROM matching JOIN (${lineTables}) ON event.id = matching.id
    WHERE ${after ? sql`(place, event.id) < (${after.at}, ${after.id})` : sql`true`}
    ORDER BY place DESC, event.id DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = lines.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    rows: await toRows(db, { viewer, mutedWords: null }, shown),
    next: lines.length > PAGE && last ? writeCursor({ at: last.rank, id: last.id }) : null,
    asOf,
  };
}

/** The tags used by the most different people this week. */
export async function trends(db: Database, viewer: Viewer): Promise<Trend[]> {
  const { rows } = await sql<Trend>`
    SELECT mode() WITHIN GROUP (ORDER BY shown_as) AS tag, count(*)::int AS posts
    FROM hashtags
    WHERE published_at > now() - interval '7 days' AND ${notBlocked(viewer, "hashtags.authorId")}
    GROUP BY hashtags.tag
    ORDER BY count(DISTINCT author_id) DESC, count(*) DESC, max(published_at) DESC, hashtags.tag
    LIMIT ${TRENDS}
  `.execute(db);
  return rows;
}
