import { type RawBuilder, sql } from "kysely";

import type { FeedPage, Person } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { exact, isExact } from "../page.ts";
import { loadList } from "../people/lists.ts";
import { loadPeople, type Viewer } from "../people/read.ts";
import { isNewestNote, type Line, lineColumns, lineTables, toRows } from "./lines.ts";
import { isWanted, isWelcome, loadReader, type Reader } from "./rules.ts";

const PAGE = 20;
/** `countFresh` stops counting here. */
const MOST_FRESH = 100;

interface Place {
  /**
   * When the first page was read. What goes out later waits above the feed, so that the pages below
   * stay as they were.
   */
  asOf: string;
  /** The last row of the page before. */
  after: { rank: string; id: string } | null;
}

/** A cursor we did not write reads as the first page. */
function readPlace(cursor: string | undefined): Place | null {
  const [asOf = "", rank = "", id = ""] = cursor?.split("|") ?? [];
  return isExact(asOf) && isExact(rank) && /^[0-9a-z]{1,16}$/.test(id)
    ? { asOf, after: { rank, id } }
    : null;
}

/** The latest that is out, not the time of now: something may be going out this very moment. */
async function latest(db: Database): Promise<string> {
  const { rows } = await sql<{ at: string }>`
    SELECT ${exact("published_at")} AS at FROM posts
    WHERE published_at IS NOT NULL AND kind <> 'reply'
    ORDER BY published_at DESC, id DESC LIMIT 1
  `.execute(db);
  return rows[0]?.at ?? "1970-01-01T00:00:00.000000Z";
}

/** Reads at most `limit` lines of a feed, from a place down. */
type Source = (db: Database, reader: Reader, place: Place, limit: number) => Promise<Line[]>;

/** The people someone follows, and they themselves. */
const peopleFollowed = (viewer: string) => sql`
  SELECT followed_id AS id FROM follows WHERE follower_id = ${viewer}
  UNION ALL SELECT ${viewer}`;

/** How many of the latest posts to look through before asking for those of each person. */
const NEAR = 2000;

/**
 * For a feed of chosen people, the newest first. Usually enough of it is among the latest posts of
 * everyone, which is one quick read. Further back it merges what each person did last, so that
 * someone who follows few people, or quiet ones, does not wait for a search through everything.
 */
const byTime =
  (people: RawBuilder<unknown>, since: Date | "-infinity" = "-infinity"): Source =>
  async (db, reader, { asOf, after }, limit) => {
    const batch = limit * 2;
    const lines: Line[] = [];
    let place = after;
    for (;;) {
      const { rows } = await sql<Line & { kept: boolean }>`
        WITH author AS MATERIALIZED (
          SELECT id FROM (${people}) person WHERE ${isWelcome(reader, "person.id")}
        ), everyone AS MATERIALIZED (
          SELECT id, published_at, author_id FROM posts
          WHERE published_at <= ${asOf} AND published_at > ${since} AND kind <> 'reply'
            AND ${place ? sql`(published_at, id) < (${place.rank}, ${place.id})` : sql`true`}
          ORDER BY published_at DESC, id DESC LIMIT ${NEAR}
        ), near AS MATERIALIZED (
          SELECT id, published_at FROM everyone WHERE author_id IN (SELECT id FROM author)
          ORDER BY published_at DESC, id DESC LIMIT ${batch}
        ), far AS MATERIALIZED (
          SELECT one.* FROM author CROSS JOIN LATERAL (
            SELECT id, published_at FROM posts
            WHERE author_id = author.id AND published_at > ${since} AND kind <> 'reply'
              AND (published_at, id) < (
                SELECT published_at, id FROM everyone ORDER BY published_at, id LIMIT 1
              )
            ORDER BY published_at DESC, id DESC LIMIT ${batch}
          ) one
          WHERE (SELECT count(*) FROM near) < ${batch}
            AND (SELECT count(*) FROM everyone) = ${NEAR}
        ), latest AS MATERIALIZED (
          SELECT * FROM (TABLE near UNION ALL TABLE far) one
          ORDER BY published_at DESC, id DESC LIMIT ${batch}
        )
        SELECT ${lineColumns(asOf, reader.timeZone)}, ${exact("event.publishedAt")} AS rank,
          CASE WHEN event.deleted_at IS NOT NULL THEN ${isNewestNote(asOf, reader.timeZone)}
            ELSE ${isWanted(reader, "post")} AND NOT EXISTS (
              SELECT FROM posts newer
              WHERE newer.repost_of_id = post.id AND newer.deleted_at IS NULL
                AND newer.published_at <= ${asOf}
                AND (newer.published_at, newer.id) > (event.published_at, event.id)
                AND newer.author_id IN (SELECT id FROM author)
            ) END AS kept
        FROM latest JOIN (${lineTables}) ON event.id = latest.id
        ORDER BY event.published_at DESC, event.id DESC
      `.execute(db);
      lines.push(...rows.filter((row) => row.kept));
      place = rows.at(-1) ?? null;
      if (lines.length >= limit || rows.length < batch) return lines.slice(0, limit);
    }
  };

/** How much later a post seems to have gone out when you follow its author. Like six times the likes. */
const PUSH = sql`interval '4 hours'`;

/**
 * "For you". A post's place is the time it went out, moved later by 90 minutes each time its
 * likes double (`posts.hot`), and by four hours if you follow its author. So a post from this morning
 * with 255 likes stands next to one from just now with none, and what goes out today is always near
 * the top: people waited a month for it. Such a place does not change as time passes, which keeps
 * the pages in order. A repost or a deletion note counts as a post without
 * likes that went out that day.
 *
 * Everybody else's posts come straight from the index. Then yours only have to be looked for down
 * to four hours below the last of those.
 */
const byHeat: Source = async (db, reader, { asOf, after }, limit) => {
  const isClose = (author: string) =>
    sql<boolean>`${sql.ref(author)} IN (SELECT id FROM close_people)`;
  const pushFor = (author: string) =>
    sql`CASE WHEN ${isClose(author)} THEN ${PUSH} ELSE interval '0' END`;

  const lines = (push: RawBuilder<unknown>, who: RawBuilder<boolean>, from: RawBuilder<unknown>) =>
    sql`
      SELECT ${lineColumns(asOf, reader.timeZone)}, (event.hot + ${push}) AT TIME ZONE 'UTC' AS place
      FROM ${lineTables}
      WHERE event.published_at <= ${asOf} AND event.kind <> 'reply'
        AND ${after ? sql`(event.hot, event.id) < (${after.rank}::timestamp - ${push}, ${after.id})` : sql`true`}
        AND event.hot >= ${from}
        AND ${who} AND ${isWelcome(reader, "event.authorId")}
        AND CASE WHEN event.deleted_at IS NOT NULL THEN ${isNewestNote(asOf, reader.timeZone)}
          ELSE ${isWanted(reader, "post")} AND NOT EXISTS (
            SELECT FROM posts other
            WHERE other.id = event.repost_of_id
              AND (other.hot + ${pushFor("other.authorId")}, other.id) > (event.hot + ${push}, event.id)
          ) AND NOT EXISTS (
            SELECT FROM posts other
            WHERE other.repost_of_id = post.id AND other.deleted_at IS NULL
              AND other.published_at <= ${asOf}
              AND other.published_at >= (event.hot + ${push} - ${PUSH}) AT TIME ZONE 'UTC'
              AND (other.hot + ${pushFor("other.authorId")}, other.id) > (event.hot + ${push}, event.id)
              AND ${isWelcome(reader, "other.authorId")}
          ) END
      ORDER BY event.hot DESC, event.id DESC
      LIMIT ${limit}`;

  const { rows } = await sql<Line>`
    WITH close_people AS MATERIALIZED (${peopleFollowed(reader.viewer ?? "")}
    ), others AS MATERIALIZED (
      ${lines(sql`interval '0'`, sql`NOT ${isClose("event.authorId")}`, sql`'-infinity'`)}
    ), close AS MATERIALIZED (
      ${lines(
        PUSH,
        isClose("event.authorId"),
        sql`(SELECT CASE count(*) WHEN ${limit} THEN min(place) AT TIME ZONE 'UTC' - ${PUSH} ELSE '-infinity' END FROM others)`,
      )}
    )
    SELECT *, ${exact("place")} AS rank FROM (TABLE others UNION ALL TABLE close) line
    ORDER BY place DESC, id DESC
    LIMIT ${limit}
  `.execute(db);
  return rows;
};

/** Fails for a list the viewer may not see. Signed out, "following" is "for-you" too. */
async function sourceOf(db: Database, viewer: Viewer, name: string, since?: Date) {
  if (name.startsWith("list:")) {
    const { id } = await loadList(db, viewer, name.slice("list:".length));
    return byTime(sql`SELECT user_id AS id FROM list_members WHERE list_id = ${id}`, since);
  }
  return name === "following" && viewer !== null ? byTime(peopleFollowed(viewer), since) : byHeat;
}

/** `following`, `for-you` or `list:<id>`. */
export async function loadHomeFeed(
  db: Database,
  viewer: Viewer,
  name: string,
  { cursor, timeZone }: { cursor?: string | undefined; timeZone?: string } = {},
): Promise<FeedPage> {
  const reader = await loadReader(db, viewer, timeZone);
  const place = readPlace(cursor) ?? { asOf: await latest(db), after: null };
  const source = await sourceOf(db, viewer, name);
  const lines = await source(db, reader, place, PAGE + 1);
  const shown = lines.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    rows: await toRows(db, reader, shown, { withReplies: true }),
    next: lines.length > PAGE && last ? [place.asOf, last.rank, last.id].join("|") : null,
    asOf: place.asOf,
  };
}

/**
 * How many posts and reposts went out since, and whose, the newest first. "For you" is not in the
 * order of time, so there it is how many new ones the first page would show.
 */
export async function countFresh(
  db: Database,
  viewer: Viewer,
  name: string,
  since: Date,
): Promise<{ count: number; people: Person[] }> {
  const reader = await loadReader(db, viewer);
  const place = { asOf: await latest(db), after: null };
  const source = await sourceOf(db, viewer, name, since);
  const lines = await source(db, reader, place, source === byHeat ? PAGE : MOST_FRESH);
  const fresh = lines.filter((line) => !line.deleted && line.publishedAt > since);
  const ids = [...new Set(fresh.map((line) => line.authorId))].slice(0, 3);
  const people = await loadPeople(db, ids);
  return { count: fresh.length, people: ids.flatMap((id) => people.get(id) ?? []) };
}
