import { sql } from "kysely";

import type { Notification } from "#/shared/contract.ts";

import { announce } from "../bus.ts";
import { type Database, exact, readCursor, writeCursor } from "../db.ts";
import { isClean, loadReader, type Reader } from "../feeds/rules.ts";
import { isWelcome } from "../posts/lists.ts";
import { isGone, loadPosts } from "../posts/read.ts";
import { loadPeople } from "./read.ts";

const PAGE = 20;
const MOST_FACES = 8;
/** The number on the bell stops here. */
const MOST_UNREAD = 100;

/**
 * Likes of one post on one day are one notification, and so are reposts of one post and new
 * followers. The day is in UTC, because the server does not know where the reader is.
 */
const isGrouped = sql<boolean>`notice.kind IN ('like', 'repost', 'follow')`;
const isSameGroup = sql<boolean>`(
  other.user_id = notice.user_id
  AND other.created_at >= date_trunc('day', notice.created_at, 'UTC')
  AND other.created_at < date_trunc('day', notice.created_at, 'UTC') + interval '24 hours'
  AND (other.id = notice.id OR (
    ${isGrouped} AND other.kind = notice.kind AND other.post_id IS NOT DISTINCT FROM notice.post_id
  ))
)`;

/** Yourself is the actor when your own repost went out. */
const isWelcomeActor = ({ viewer }: Reader, notice: string) => sql<boolean>`(
  ${sql.ref(`${notice}.actorId`)} IS NULL OR ${isWelcome(viewer, `${notice}.actorId`)}
)`;

/**
 * The newest of each group stands for all of it. Checked again on reading, because people block,
 * mute and delete after they were told.
 */
const selectNotices = (reader: Reader) => sql`
  FROM notifications notice LEFT JOIN posts post ON post.id = notice.post_id
  WHERE notice.user_id = ${reader.viewer}
    AND ${isWelcomeActor(reader, "notice")}
    AND (notice.kind = 'follow' OR (
      post.published_at IS NOT NULL AND post.deleted_at IS NULL
      AND ${isClean(reader, "post")}
      AND NOT EXISTS (
        SELECT FROM muted_conversations
        WHERE user_id = ${reader.viewer} AND root_id = coalesce(post.root_id, post.id)
      )
    ))
    AND NOT EXISTS (
      SELECT FROM notifications other
      WHERE ${isSameGroup} AND (other.created_at, other.id) > (notice.created_at, notice.id)
        AND ${isWelcomeActor(reader, "other")}
    )`;

export async function listNotifications(
  db: Database,
  viewer: string,
  tab: "all" | "mentions",
  cursor?: string,
): Promise<{ items: Notification[]; next: string | null }> {
  const reader = await loadReader(db, viewer);
  const after = readCursor(cursor);
  const { rows } = await sql<{
    id: string;
    at: string;
    kind: Notification["kind"];
    postId: string | null;
    createdAt: Date;
    unread: boolean;
    actorIds: string[];
    total: number;
  }>`
    WITH page AS MATERIALIZED (
      SELECT notice.*, ${exact("notice.created_at")} AS at
      ${selectNotices(reader)}
        AND ${tab === "mentions" ? sql`notice.kind IN ('mention', 'reply', 'quote')` : sql`true`}
        AND ${after ? sql`(notice.created_at, notice.id) < (${after.at}, ${after.id})` : sql`true`}
      ORDER BY notice.created_at DESC, notice.id DESC
      LIMIT ${PAGE + 1}
    )
    SELECT notice.id, notice.at, notice.kind, notice.post_id, notice.created_at,
      notice.created_at > (SELECT notifications_seen_at FROM users WHERE id = ${viewer}) AS unread,
      coalesce(actors.ids[:${MOST_FACES}], '{}') AS actor_ids, coalesce(cardinality(actors.ids), 0) AS total
    FROM page notice CROSS JOIN LATERAL (
      SELECT array_agg(other.actor_id ORDER BY other.created_at DESC, other.id DESC) AS ids
      FROM notifications other
      WHERE ${isSameGroup} AND other.actor_id IS NOT NULL AND ${isWelcomeActor(reader, "other")}
    ) actors
    ORDER BY notice.created_at DESC, notice.id DESC
  `.execute(db);

  const shown = rows.slice(0, PAGE);
  const [people, posts] = await Promise.all([
    loadPeople(
      db,
      shown.flatMap((row) => row.actorIds),
    ),
    loadPosts(
      db,
      viewer,
      shown.flatMap((row) => row.postId ?? []),
    ),
  ]);
  const last = shown.at(-1);
  return {
    items: shown.flatMap((row): Notification[] => {
      const post = posts.get(row.postId ?? "") ?? null;
      if (post && isGone(post)) return [];
      return [
        {
          // Stays the same when more people join the group, so the row can move up.
          key:
            row.kind === "like" || row.kind === "repost" || row.kind === "follow"
              ? [row.kind, row.postId ?? "", row.createdAt.toISOString().slice(0, 10)].join(":")
              : row.id,
          kind: row.kind,
          people: row.actorIds.flatMap((id) => people.get(id) ?? []),
          total: row.total,
          post,
          at: row.createdAt.toISOString(),
          unread: row.unread,
        },
      ];
    }),
    next: rows.length > PAGE && last ? writeCursor(last) : null,
  };
}

/** For the bell. Counts groups, like the page does. */
export async function countUnread(db: Database, viewer: string): Promise<number> {
  const reader = await loadReader(db, viewer);
  const { rows } = await sql<{ count: number }>`
    SELECT count(*)::int AS count FROM (
      SELECT ${selectNotices(reader)}
        AND notice.created_at > (SELECT notifications_seen_at FROM users WHERE id = ${viewer})
      LIMIT ${MOST_UNREAD}
    ) unread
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
