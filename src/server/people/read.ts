import { sql } from "kysely";

import type { Person, PersonCard } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { mediaUrl } from "../media/url.ts";
import { pageOfIds, type Source } from "../page.ts";

/** Whoever is asking. Null when signed out. */
export type Viewer = string | null;

/**
 * True unless one of the two has blocked the other. Use it wherever people or posts are listed.
 * `column` holds the other person's id, such as "posts.authorId".
 */
export const notBlocked = (viewer: Viewer, column: string) =>
  viewer === null
    ? sql<boolean>`true`
    : // Two questions, not one with OR: Postgres can answer each from a small list in memory.
      sql<boolean>`(
        NOT EXISTS (SELECT FROM blocks WHERE blocker_id = ${viewer} AND blocked_id = ${sql.ref(column)})
        AND NOT EXISTS (SELECT FROM blocks WHERE blocked_id = ${viewer} AND blocker_id = ${sql.ref(column)})
      )`;

const hasBanner = sql<boolean>`banner IS NOT NULL`.as("hasBanner");

/** Names and photos by id. Always the current ones, not those from the day a post was written. */
export async function loadPeople(
  db: Database,
  ids: Iterable<string>,
): Promise<Map<string, Person>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .selectFrom("users")
    .select(["id", "handle", "name", "avatar", hasBanner])
    .where("id", "in", wanted)
    .execute();
  return new Map(rows.map((row) => [row.id, { ...row, avatar: mediaUrl(row.avatar) }]));
}

/** The same with a bio, numbers and how the viewer stands with them. Keeps the order of `ids`. */
export async function loadCards(
  db: Database,
  viewer: Viewer,
  ids: readonly string[],
): Promise<PersonCard[]> {
  if (ids.length === 0) return [];
  const me = viewer ?? "";
  const rows = await db
    .selectFrom("users")
    .select(["id", "handle", "name", "avatar", hasBanner, "bio", "followers", "following"])
    .select([
      sql<boolean>`EXISTS (SELECT FROM follows WHERE follower_id = ${me} AND followed_id = users.id)`.as(
        "isFollowing",
      ),
      sql<boolean>`EXISTS (SELECT FROM follows WHERE follower_id = ${me} AND followed_id = users.id AND notified)`.as(
        "notified",
      ),
      sql<boolean>`EXISTS (SELECT FROM follows WHERE follower_id = users.id AND followed_id = ${me})`.as(
        "followsYou",
      ),
      sql<boolean>`EXISTS (SELECT FROM mutes WHERE muter_id = ${me} AND muted_id = users.id)`.as(
        "muting",
      ),
      sql<boolean>`EXISTS (SELECT FROM blocks WHERE blocker_id = ${me} AND blocked_id = users.id)`.as(
        "blocking",
      ),
      sql<boolean>`EXISTS (SELECT FROM blocks WHERE blocker_id = users.id AND blocked_id = ${me})`.as(
        "blockedBy",
      ),
    ])
    .where("id", "in", [...new Set(ids)])
    .execute();
  const cards = new Map(
    rows.map(({ isFollowing, notified, followsYou, muting, blocking, blockedBy, ...person }) => [
      person.id,
      {
        ...person,
        avatar: mediaUrl(person.avatar),
        relation:
          viewer === null || viewer === person.id
            ? null
            : { following: isFollowing, notified, followsYou, muting, blocking, blockedBy },
      },
    ]),
  );
  return ids.flatMap((id) => cards.get(id) ?? []);
}

/** People from any table that says since when, the latest first. */
export async function pageOfPeople(
  db: Database,
  viewer: Viewer,
  cursor: string | undefined,
  source: Source,
) {
  const { ids, next } = await pageOfIds(db, cursor, source);
  return { items: await loadCards(db, viewer, ids), next };
}
