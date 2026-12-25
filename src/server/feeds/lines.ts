import { sql } from "kysely";

import type { FeedRow } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { loadPeople } from "../people/read.ts";
import { isGone, loadPosts } from "../posts/read.ts";
import { endOfDay, startOfDay } from "../zone.ts";
import { isWanted, type Reader } from "./rules.ts";

/** One place in a feed, before anything is loaded for it. */
export interface Line {
  /** The row in `posts` that takes this place: a post, a reply or a repost, there or deleted. */
  id: string;
  authorId: string;
  kind: "post" | "reply" | "repost";
  /** The post to show. The original, for a repost. */
  postId: string;
  /** What a reply answers. */
  parentId: string | null;
  deleted: boolean;
  wasLive: boolean;
  /** How many notes share this one. */
  notes: number;
  dueAt: Date;
  /** The day it was due, where the reader is. */
  day: string;
  publishedAt: Date;
  /** The time the feed is ordered by, from `exact`. */
  rank: string;
}

const due = sql.ref("event.dueAt");

/** Deletions by one person of the same kind and due the same day, which share the row of the newest. */
const sameNote = (until: string, timeZone: string) => sql<boolean>`(
  note.author_id = event.author_id AND note.kind = event.kind AND note.kind <> 'reply'
  AND note.published_at <= ${until}::timestamptz AND note.deleted_at IS NOT NULL
  AND note.due_at >= ${startOfDay(due, timeZone)} AND note.due_at < ${endOfDay(due, timeZone)}
  AND (note.deleted_at >= note.published_at) = (event.deleted_at >= event.published_at)
)`;

export const isNewestNote = (until: string, timeZone: string) => sql<boolean>`NOT EXISTS (
  SELECT FROM posts note WHERE ${sameNote(until, timeZone)}
    AND (note.published_at, note.id) > (event.published_at, event.id)
)`;

/** The columns of a `Line`. Needs `posts event`, and `posts post` for the original of a repost. */
export const lineColumns = (until: string, timeZone: string) => sql`
  event.id, event.author_id, event.kind, post.id AS post_id, event.parent_id, event.due_at, event.published_at,
  to_char(event.due_at AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
  event.deleted_at IS NOT NULL AS deleted,
  coalesce(event.deleted_at >= event.published_at, false) AS was_live,
  CASE WHEN event.deleted_at IS NULL THEN 0
    ELSE (SELECT count(*)::int FROM posts note WHERE ${sameNote(until, timeZone)}) END AS notes`;

export const lineTables = sql`
  posts event JOIN posts post ON post.id = coalesce(event.repost_of_id, event.id)`;

/**
 * At most one reply per post, by its author or by someone the reader follows. Two likes make it
 * worth showing. With fewer it would be a way around the wait, since anyone can like their own.
 */
async function pickReplies(db: Database, reader: Reader, postIds: string[]) {
  if (postIds.length === 0) return new Map<string, string>();
  const { rows } = await sql<{ postId: string; replyId: string }>`
    SELECT post.id AS post_id, reply.id AS reply_id
    FROM posts post CROSS JOIN LATERAL (
      SELECT reply.id FROM posts reply
      WHERE reply.parent_id = post.id AND reply.likes >= 2 AND NOT reply.hidden_reply
        AND (reply.author_id = post.author_id OR EXISTS (
          SELECT FROM follows
          WHERE follower_id = ${reader.viewer ?? ""} AND followed_id = reply.author_id
        ))
        AND ${isWanted(reader, "reply")}
      ORDER BY reply.likes DESC, reply.published_at DESC, reply.id DESC
      LIMIT 1
    ) reply
    WHERE post.id = ANY(${postIds})
  `.execute(db);
  return new Map(rows.map(({ postId, replyId }) => [postId, replyId]));
}

interface Extras {
  /** Puts a good reply under a post. */
  withReplies?: boolean;
  /** Puts what a reply answers above it. */
  withParents?: boolean;
  /** Every part of a post, not only the first few. */
  isWhole?: boolean;
}

/** Loads everything the rows show. A post that went away in the meantime is left out. */
export async function toRows(
  db: Database,
  reader: Reader,
  lines: readonly Line[],
  { withReplies = false, withParents = false, isWhole = false }: Extras = {},
): Promise<FeedRow[]> {
  const shown = lines.filter((line) => !line.deleted).map((line) => line.postId);
  const replies = withReplies ? await pickReplies(db, reader, shown) : new Map<string, string>();
  const parents = withParents ? lines.flatMap((line) => line.parentId ?? []) : [];
  const [posts, people] = await Promise.all([
    loadPosts(db, reader.viewer, [...shown, ...replies.values(), ...parents], { isWhole }),
    loadPeople(
      db,
      lines.filter((line) => line.deleted || line.kind === "repost").map((line) => line.authorId),
    ),
  ]);
  return lines.flatMap((line): FeedRow[] => {
    const author = people.get(line.authorId);
    if (line.deleted) {
      if (!author) return [];
      const what = line.kind === "repost" ? "repost" : "post";
      return [
        {
          kind: "deleted",
          key: ["deleted", what, line.wasLive ? "live" : "waiting", line.authorId, line.day].join(
            ":",
          ),
          author,
          what,
          count: line.notes,
          dueAt: line.dueAt.toISOString(),
          wasLive: line.wasLive,
        },
      ];
    }
    const post = posts.get(line.postId);
    if (!post || isGone(post)) return [];
    const reply = posts.get(replies.get(line.postId) ?? "");
    return [
      {
        kind: "post",
        key: line.postId,
        post,
        repostedBy: (line.kind === "repost" && author) || null,
        pinned: false,
        parent: (withParents && posts.get(line.parentId ?? "")) || null,
        reply: reply && !isGone(reply) ? reply : null,
      },
    ];
  });
}
