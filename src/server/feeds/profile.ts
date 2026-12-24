import { type RawBuilder, sql } from "kysely";

import type { FeedPage } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { forbidden } from "../errors.ts";
import { exact, readCursor, writeCursor } from "../page.ts";
import { areApart } from "../people/profile.ts";
import { notBlocked, type Viewer } from "../people/read.ts";
import { isGone, loadPosts } from "../posts/read.ts";
import { isNewestNote, type Line, lineColumns, lineTables, toRows } from "./lines.ts";
import type { Reader } from "./rules.ts";

const PAGE = 20;

export type ProfileTab = "posts" | "replies" | "reposts" | "media" | "likes";

interface Lines {
  from?: RawBuilder<unknown>;
  where: RawBuilder<unknown>;
  /** The column with the time that orders them. */
  time?: string;
}

function linesOf({ viewer, timeZone }: Reader, id: string, tab: ProfileTab): Lines {
  const isNote = sql`event.deleted_at IS NOT NULL AND ${isNewestNote("infinity", timeZone)}`;
  const own = (kinds: string) =>
    sql`event.author_id = ${id} AND event.published_at IS NOT NULL AND event.kind ${sql.raw(kinds)}`;
  const isPinned = sql`event.id = (SELECT pinned_post_id FROM users WHERE id = ${id})`;
  const visible = sql`post.published_at IS NOT NULL AND post.deleted_at IS NULL
    AND ${notBlocked(viewer, "post.authorId")}`;
  switch (tab) {
    case "posts":
      return {
        where: sql`${own("= 'post'")} AND (${isPinned}) IS NOT TRUE AND (event.deleted_at IS NULL OR ${isNote})`,
      };
    case "replies":
      return { where: sql`${own("= 'reply'")} AND event.deleted_at IS NULL` };
    case "reposts":
      return {
        where: sql`${own("= 'repost'")} AND CASE WHEN event.deleted_at IS NULL THEN ${visible} ELSE ${isNote} END`,
      };
    case "media":
      return {
        where: sql`${own("IN ('post', 'reply')")} AND event.has_media AND event.deleted_at IS NULL`,
      };
    case "likes":
      return {
        from: sql`likes JOIN (${lineTables}) ON event.id = likes.post_id`,
        where: sql`likes.user_id = ${id} AND ${visible}`,
        time: "likes.created_at",
      };
  }
}

/**
 * What someone did, the newest first. Muting changes nothing here: whoever opens a profile wants to
 * see it.
 */
export async function loadProfileFeed(
  db: Database,
  viewer: Viewer,
  id: string,
  tab: ProfileTab,
  { cursor, timeZone = "UTC" }: { cursor?: string | undefined; timeZone?: string } = {},
): Promise<FeedPage> {
  if (tab === "likes" && viewer !== id) throw forbidden("Only they can see what they liked.");
  const asOf = new Date().toISOString();
  if (await areApart(db, viewer, id)) return { rows: [], next: null, asOf };

  const reader: Reader = { viewer, mutedWords: null, timeZone };
  const after = readCursor(cursor);
  const { from = lineTables, where, time = "event.published_at" } = linesOf(reader, id, tab);
  const at = sql.ref(time);
  const { rows: lines } = await sql<Line>`
    SELECT ${lineColumns("infinity", timeZone)}, ${exact(time)} AS rank
    FROM ${from}
    WHERE ${where} AND ${after ? sql`(${at}, event.id) < (${after.at}, ${after.id})` : sql`true`}
    ORDER BY ${at} DESC, event.id DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = lines.slice(0, PAGE);
  const last = shown.at(-1);
  const [pinned, rows] = await Promise.all([
    tab === "posts" && !after ? loadPinned(db, viewer, id) : [],
    toRows(db, reader, shown, { withParents: tab === "replies", isWhole: tab === "media" }),
  ]);
  return {
    rows: [...pinned, ...rows],
    next: lines.length > PAGE && last ? writeCursor({ at: last.rank, id: last.id }) : null,
    asOf,
  };
}

async function loadPinned(db: Database, viewer: Viewer, id: string): Promise<FeedPage["rows"]> {
  const { pinnedPostId } = await db
    .selectFrom("users")
    .select("pinnedPostId")
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  if (!pinnedPostId) return [];
  const post = (await loadPosts(db, viewer, [pinnedPostId])).get(pinnedPostId)!;
  if (isGone(post)) return [];
  return [
    { kind: "post", key: post.id, post, repostedBy: null, pinned: true, parent: null, reply: null },
  ];
}
