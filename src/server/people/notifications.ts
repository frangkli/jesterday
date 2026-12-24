import { type RawBuilder, sql } from "kysely";

import type { Notification } from "#/shared/contract.ts";

import { announce } from "../bus.ts";
import { type Database, exact, readCursor, writeCursor } from "../db.ts";
import { isClean, loadReader, type Reader } from "../feeds/rules.ts";
import { isWelcome } from "../posts/lists.ts";
import { isGone, loadPosts } from "../posts/read.ts";
import { loadPeople } from "./read.ts";

const PAGE = 20;
const MOST_FACES = 8;
/** Notices read at a time, and then on to the end of that day. */
const BATCH = 300;
/** The number on the bell looks at this many. */
const MOST_UNREAD = 1000;

/**
 * Likes of one post on one day are one notification, and so are reposts of one post and new
 * followers. The day is in UTC, because the server does not know where the reader is.
 */
const groupKey = sql`CASE WHEN notice.kind IN ('like', 'repost', 'follow')
  THEN concat_ws(':', notice.kind, notice.post_id, to_char(notice.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'))
  ELSE notice.id END`;

// Both are checked when someone is told and again here, because people block, mute and delete later.

/** Nobody did it when time did, and you did it when your own repost went out. */
const isFromWelcome = (viewer: string) => sql<boolean>`(
  notice.actor_id IS NULL OR ${isWelcome(viewer, "notice.actorId")}
)`;

const isAboutWanted = (reader: Reader) => sql<boolean>`(
  notice.kind = 'follow' OR (
    post.published_at IS NOT NULL AND post.deleted_at IS NULL AND ${isClean(reader, "post")}
    AND NOT EXISTS (
      SELECT FROM muted_conversations
      WHERE user_id = ${reader.viewer} AND root_id = coalesce(post.root_id, post.id)
    )
  )
)`;

interface Group {
  key: string;
  kind: Notification["kind"];
  postId: string | null;
  /** The newest notice in it. */
  id: string;
  at: string;
  unread: boolean;
  actorIds: string[];
  total: number;
}

/** The start of the day that a batch of notices ends in, or null when they are the last ones. */
async function dayOf(
  db: Database,
  viewer: string,
  isInTab: RawBuilder<unknown>,
  until: RawBuilder<unknown>,
) {
  const { rows } = await sql<{ day: string }>`
    SELECT date_trunc('day', created_at, 'UTC')::text AS day FROM notifications
    WHERE user_id = ${viewer} AND ${isInTab} AND created_at < ${until}
    ORDER BY created_at DESC, id DESC OFFSET ${BATCH} LIMIT 1
  `.execute(db);
  return rows[0]?.day ?? null;
}

export async function listNotifications(
  db: Database,
  viewer: string,
  tab: "all" | "mentions",
  cursor?: string,
): Promise<{ items: Notification[]; next: string | null }> {
  const reader = await loadReader(db, viewer);
  const isInTab = tab === "all" ? sql`true` : sql`kind IN ('mention', 'reply', 'quote')`;
  const after = readCursor(cursor);
  const groups: Group[] = [];
  // Reads whole days, so that every group is complete. Begins with all of the day the last page
  // ended in: what is left of that day may belong to a group that was already shown.
  let until = after
    ? sql`date_trunc('day', ${after.at}::timestamptz, 'UTC') + interval '24 hours'`
    : sql`'infinity'`;
  for (;;) {
    const from = await dayOf(db, viewer, isInTab, until);
    const { rows } = await sql<Group>`
      SELECT notice.*, ${exact("notice.at")} AS at,
        notice.at > (SELECT notifications_seen_at FROM users WHERE id = ${viewer}) AS unread
      FROM (
        SELECT ${groupKey} AS key, kind, post_id, max(created_at) AS at,
          (array_agg(id ORDER BY created_at DESC, id DESC))[1] AS id,
          coalesce((array_agg(actor_id ORDER BY created_at DESC, id DESC) FILTER (WHERE actor_id IS NOT NULL))[:${MOST_FACES}], '{}') AS actor_ids,
          count(actor_id)::int AS total
        FROM notifications notice
        WHERE user_id = ${viewer} AND created_at < ${until} AND created_at >= ${from ?? "-infinity"}
          AND ${isInTab}
          AND ${isFromWelcome(viewer)}
        GROUP BY 1, kind, post_id
      ) notice LEFT JOIN posts post ON post.id = notice.post_id
      WHERE ${after ? sql`(notice.at, notice.id) < (${after.at}, ${after.id})` : sql`true`}
        AND ${isAboutWanted(reader)}
      ORDER BY notice.at DESC, notice.id DESC
      LIMIT ${PAGE + 1 - groups.length}
    `.execute(db);
    groups.push(...rows);
    if (groups.length > PAGE || from === null) break;
    until = sql`${from}`;
  }
  const shown = groups.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    items: await toNotifications(db, viewer, shown),
    next: groups.length > PAGE && last ? writeCursor(last) : null,
  };
}

async function toNotifications(
  db: Database,
  viewer: string,
  groups: Group[],
): Promise<Notification[]> {
  const [people, posts] = await Promise.all([
    loadPeople(
      db,
      groups.flatMap((group) => group.actorIds),
    ),
    loadPosts(
      db,
      viewer,
      groups.flatMap((group) => group.postId ?? []),
    ),
  ]);
  return groups.flatMap(({ key, kind, postId, at, unread, actorIds, total }): Notification[] => {
    const post = posts.get(postId ?? "") ?? null;
    if (post && isGone(post)) return [];
    const actors = actorIds.flatMap((id) => people.get(id) ?? []);
    return [{ key, kind, people: actors, total, post, at, unread }];
  });
}

/** For the bell. Counts groups, like the page does. */
export async function countUnread(db: Database, viewer: string): Promise<number> {
  const reader = await loadReader(db, viewer);
  const { rows } = await sql<{ count: number }>`
    SELECT count(DISTINCT ${groupKey})::int AS count
    FROM (
      SELECT * FROM notifications
      WHERE user_id = ${viewer}
        AND created_at > (SELECT notifications_seen_at FROM users WHERE id = ${viewer})
      ORDER BY created_at DESC, id DESC LIMIT ${MOST_UNREAD}
    ) notice LEFT JOIN posts post ON post.id = notice.post_id
    WHERE ${isFromWelcome(viewer)} AND ${isAboutWanted(reader)}
  `.execute(db);
  return rows[0]!.count;
}

/** Tells the person's other pages too, so the number goes there as well. */
export async function markSeen(db: Database, viewer: string) {
  await db.transaction().execute(async (tx) => {
    await tx
      .updateTable("users")
      .set({ notificationsSeenAt: sql<Date>`now()` })
      .where("id", "=", viewer)
      .execute();
    await announce(tx, { kind: "inbox", to: viewer });
  });
}
