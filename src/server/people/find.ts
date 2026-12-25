import { sql } from "kysely";

import type { Person, PersonCard } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { isWelcome } from "../feeds/rules.ts";
import { oneLine } from "../text.ts";
import { loadCards, loadPeople, notBlocked, type Viewer } from "./read.ts";

const SUGGESTED = 20;
const FOUND = 8;
const PAGE = 30;

/** People followed by those you followed last, the most often first. Then whoever is popular. */
export async function suggestPeople(db: Database, viewer: Viewer): Promise<PersonCard[]> {
  const { rows } = await sql<{ id: string }>`
    WITH friend AS (
      SELECT followed_id AS id FROM follows WHERE follower_id = ${viewer}
      ORDER BY created_at DESC LIMIT 100
    ), through AS (
      SELECT followed_id AS id, count(*) AS friends
      FROM follows WHERE follower_id IN (SELECT id FROM friend) GROUP BY followed_id
    )
    SELECT users.id FROM users LEFT JOIN through ON through.id = users.id
    WHERE users.id IS DISTINCT FROM ${viewer} AND ${isWelcome({ viewer }, "users.id")}
      AND NOT EXISTS (
        SELECT FROM follows WHERE follower_id = ${viewer} AND followed_id = users.id
      )
    ORDER BY coalesce(through.friends, 0) DESC, users.followers DESC, users.id
    LIMIT ${SUGGESTED}
  `.execute(db);
  return loadCards(
    db,
    viewer,
    rows.map((row) => row.id),
  );
}

interface Wanted {
  limit: number;
  offset?: number;
  /** `close` also finds those written a little differently. */
  match?: "close" | "exact" | undefined;
}

/**
 * Ids of people by handle or name. First those where a word starts like that, then those written
 * a little differently. People you follow come first in both.
 */
async function matchPeople(
  db: Database,
  viewer: Viewer,
  typed: string,
  { limit, offset = 0, match = "close" }: Wanted,
) {
  const text = oneLine(typed).replace(/^@/, "").toLowerCase();
  if (!text) return [];
  const start = text.replaceAll(/[\\%_]/g, "\\$&");
  const starts = sql<boolean>`(lower(handle) LIKE ${`${start}%`}
    OR plain(name) LIKE plain(${`${start}%`}) OR plain(name) LIKE plain(${`% ${start}%`}))`;
  const isAlike = sql<boolean>`(lower(handle) % ${text} OR plain(${text}) <% plain(name))`;
  const { rows } = await sql<{ id: string }>`
    SELECT id FROM users
    WHERE ${match === "close" ? sql`(${starts} OR ${isAlike})` : starts}
      AND ${notBlocked(viewer, "users.id")}
    ORDER BY ${starts} DESC, lower(handle) = ${text} DESC,
      EXISTS (SELECT FROM follows WHERE follower_id = ${viewer} AND followed_id = users.id) DESC,
      CASE WHEN ${starts} THEN 0
        ELSE greatest(similarity(${text}, lower(handle)), word_similarity(plain(${text}), plain(name)))
      END DESC,
      followers DESC, id
    LIMIT ${limit} OFFSET ${offset}
  `.execute(db);
  return rows.map((row) => row.id);
}

/** For `@` while writing. Nothing typed yet gives the people you followed last. */
export async function findPeople(db: Database, viewer: string, typed: string): Promise<Person[]> {
  const ids = oneLine(typed).replace(/^@/, "")
    ? await matchPeople(db, viewer, typed, { limit: FOUND })
    : (
        await db
          .selectFrom("follows")
          .select("followedId")
          .where("followerId", "=", viewer)
          .orderBy("createdAt", "desc")
          .orderBy("followedId")
          .limit(FOUND)
          .execute()
      ).map((row) => row.followedId);
  const people = await loadPeople(db, ids);
  return ids.flatMap((id) => people.get(id) ?? []);
}

/** The order has too many parts for a cursor of its own, so this one is a number of people. */
export async function searchPeople(
  db: Database,
  viewer: Viewer,
  { q, match, cursor }: { q: string; match?: Wanted["match"]; cursor?: string | undefined },
) {
  const offset = /^\d{1,6}$/.test(cursor ?? "") ? Number(cursor) : 0;
  const ids = await matchPeople(db, viewer, q, { limit: PAGE + 1, offset, match });
  return {
    items: await loadCards(db, viewer, ids.slice(0, PAGE)),
    next: ids.length > PAGE ? String(offset + PAGE) : null,
  };
}
