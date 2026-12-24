import { type RawBuilder, sql } from "kysely";

import type { Notification, Person } from "#/shared/contract.ts";

import { announce } from "../bus.ts";
import { type Database, transact } from "../db.ts";
import { isClean, isWelcome, loadReader, type Reader } from "../feeds/rules.ts";
import { exact, readCursor, writeCursor } from "../page.ts";
import { isGone, loadPosts } from "../posts/read.ts";
import { endOfDay, startOfDay } from "../zone.ts";
import { loadPeople } from "./read.ts";

const PAGE = 20;
const MOST_FACES = 8;
/** Notices read at a time, and then on to the end of that day. */
const BATCH = 100;
/** Counting looks at this many. */
const MOST_UNREAD = 1000;

/** Likes of one post on one day are one notification, and so are reposts of one post and new followers. */
const groupKey = ({ timeZone }: Reader) => sql`CASE WHEN notice.kind IN ('like', 'repost', 'follow')
  THEN concat_ws(':', notice.kind, notice.post_id, to_char(notice.created_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD'))
  ELSE notice.id END`;

// Both are checked when someone is told and again here, because people block, mute and delete later.

/** Nobody did it when time did, and you did it when your own repost went out. */
const isFromWelcome = (reader: Reader) => sql<boolean>`(
  notice.actor_id IS NULL OR ${isWelcome(reader, "notice.actorId")}
)`;

type Tab = "all" | "mentions";
const isInTab = (tab: Tab) =>
  tab === "all" ? sql`true` : sql`kind IN ('mention', 'reply', 'quote')`;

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
  { viewer, timeZone }: Reader,
  tab: Tab,
  until: RawBuilder<unknown>,
) {
  const { rows } = await sql<{ day: string }>`
    SELECT ${startOfDay(sql`created_at`, timeZone)}::text AS day FROM notifications
    WHERE user_id = ${viewer} AND ${isInTab(tab)} AND created_at < ${until}
    ORDER BY created_at DESC, id DESC OFFSET ${BATCH} LIMIT 1
  `.execute(db);
  return rows[0]?.day ?? null;
}

export async function listNotifications(
  db: Database,
  viewer: string,
  tab: Tab,
  { cursor, timeZone }: { cursor?: string | undefined; timeZone?: string } = {},
): Promise<{ items: Notification[]; next: string | null; asOf: string }> {
  const reader = await loadReader(db, viewer, timeZone);
  const asOf = await latest(db, viewer);
  const after = readCursor(cursor);
  const groups: Group[] = [];
  // Reads whole days, so that every group is complete. Begins with all of the day the last page
  // ended in: what is left of that day may belong to a group that was already shown.
  let until = after ? endOfDay(sql`${after.at}::timestamptz`, reader.timeZone) : sql`'infinity'`;
  for (;;) {
    const from = await dayOf(db, reader, tab, until);
    const { rows } = await sql<Group>`
      SELECT notice.*, ${exact("notice.at")} AS at,
        notice.at > (SELECT notifications_seen_at FROM users WHERE id = ${viewer}) AS unread
      FROM (
        SELECT ${groupKey(reader)} AS key, kind, post_id, max(created_at) AS at,
          (array_agg(id ORDER BY created_at DESC, id DESC))[1] AS id,
          coalesce((array_agg(actor_id ORDER BY created_at DESC, id DESC) FILTER (WHERE actor_id IS NOT NULL))[:${MOST_FACES}], '{}') AS actor_ids,
          count(actor_id)::int AS total
        FROM notifications notice
        WHERE user_id = ${viewer} AND created_at < ${until} AND created_at >= ${from ?? "-infinity"}
          AND ${isInTab(tab)}
          AND ${isFromWelcome(reader)}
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
    asOf,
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

/** When the viewer was told something last. Not the time of now: more may be on its way. */
async function latest(db: Database, viewer: string) {
  const { at } = await db
    .selectFrom("notifications")
    .select((eb) => eb.fn.max("createdAt").as("at"))
    .where("userId", "=", viewer)
    .executeTakeFirstOrThrow();
  return (at ?? new Date(0)).toISOString();
}

/** Counts groups, like the page does. */
async function countSince(db: Database, reader: Reader, tab: Tab, since: RawBuilder<unknown>) {
  const { rows } = await sql<{ count: number; actors: string[] }>`
    SELECT count(DISTINCT ${groupKey(reader)})::int AS count,
      coalesce(array_agg(notice.actor_id ORDER BY notice.created_at DESC, notice.id DESC)
        FILTER (WHERE notice.actor_id <> ${reader.viewer}), '{}') AS actors
    FROM (
      SELECT * FROM notifications
      WHERE user_id = ${reader.viewer} AND ${isInTab(tab)} AND created_at > ${since}
      ORDER BY created_at DESC, id DESC LIMIT ${MOST_UNREAD}
    ) notice LEFT JOIN posts post ON post.id = notice.post_id
    WHERE ${isFromWelcome(reader)} AND ${isAboutWanted(reader)}
  `.execute(db);
  return rows[0]!;
}

/** For the bell. */
export async function countUnread(db: Database, viewer: string, timeZone?: string) {
  const reader = await loadReader(db, viewer, timeZone);
  const seen = sql`(SELECT notifications_seen_at FROM users WHERE id = ${viewer})`;
  return (await countSince(db, reader, "all", seen)).count;
}

/** How many came after the list that someone has open, and up to three faces. */
export async function countNew(
  db: Database,
  viewer: string,
  { tab, since, timeZone }: { tab: Tab; since: Date; timeZone?: string },
): Promise<{ count: number; people: Person[] }> {
  const reader = await loadReader(db, viewer, timeZone);
  // `since` has no smaller parts than this, so the last one in the list must not count as later.
  const after = sql`${since}::timestamptz + interval '1 millisecond'`;
  const { count, actors } = await countSince(db, reader, tab, after);
  const ids = [...new Set(actors)].slice(0, 3);
  const people = await loadPeople(db, ids);
  return { count, people: ids.flatMap((id) => people.get(id) ?? []) };
}

/** Tells the person's other pages too, so the number goes there as well. */
export async function markSeen(db: Database, viewer: string) {
  await transact(db, async (tx) => {
    await tx
      .updateTable("users")
      .set({ notificationsSeenAt: sql<Date>`now()` })
      .where("id", "=", viewer)
      .execute();
    await announce(tx, { kind: "inbox", to: viewer });
  });
}
