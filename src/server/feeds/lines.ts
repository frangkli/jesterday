import { type RawBuilder, sql } from "kysely";

import type { FeedRow } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { loadPeople } from "../people/read.ts";
import { isGone, loadPosts } from "../posts/read.ts";
import { isWanted, type Reader } from "./rules.ts";

/** One place in a feed, before anything is loaded for it. */
export interface Line {
  /** The row in `posts` that takes this place: a post, a reply or a repost, there or deleted. */
  id: string;
  authorId: string;
  kind: "post" | "reply" | "repost";
  /** The post to show. The original, for a repost. */
  postId: string;
  deleted: boolean;
  wasLive: boolean;
  /** How many notes share this one. */
  notes: number;
  dueAt: Date;
  publishedAt: Date;
  /** What the feed is ordered by. A time in UTC with microseconds: a JS Date would round it. */
  rank: string;
}

const ISO = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;
/** For a time without a zone, in UTC. */
export const asText = (time: RawBuilder<unknown>) => sql<string>`to_char(${time}, ${sql.lit(ISO)})`;
export const inUtc = (time: RawBuilder<unknown>) => sql`(${time} AT TIME ZONE 'UTC')`;

/**
 * Deletions by one person of the same kind and due the same day, which share the row of the newest.
 * The day is in UTC, because the server does not know where the reader is.
 */
const sameNote = (until: string) => sql<boolean>`(
  note.author_id = event.author_id AND note.kind = event.kind
  AND note.published_at <= ${until}::timestamptz AND note.deleted_at IS NOT NULL
  AND note.due_at >= date_trunc('day', event.due_at, 'UTC')
  AND note.due_at < date_trunc('day', event.due_at, 'UTC') + interval '24 hours'
  AND (note.deleted_at >= note.published_at) = (event.deleted_at >= event.published_at)
)`;

export const isNewestNote = (until: string) => sql<boolean>`NOT EXISTS (
  SELECT FROM posts note WHERE ${sameNote(until)}
    AND (note.published_at, note.id) > (event.published_at, event.id)
)`;

/** The columns of a `Line`. Needs `posts event`, and `posts post` for the original of a repost. */
export const lineColumns = (until: string) => sql`
  event.id, event.author_id, event.kind, post.id AS post_id, event.due_at, event.published_at,
  event.deleted_at IS NOT NULL AS deleted,
  coalesce(event.deleted_at >= event.published_at, false) AS was_live,
  CASE WHEN event.deleted_at IS NULL THEN 0
    ELSE (SELECT count(*)::int FROM posts note WHERE ${sameNote(until)}) END AS notes`;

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
      WHERE reply.parent_id = post.id AND reply.likes >= 2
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
  withParents?: Map<string, string>;
  pinnedId?: string | null;
}

/** Loads everything the rows show. A post that went away in the meantime is left out. */
export async function toRows(
  db: Database,
  reader: Reader,
  lines: readonly Line[],
  { withReplies = false, withParents = new Map(), pinnedId = null }: Extras = {},
): Promise<FeedRow[]> {
  const shown = lines.filter((line) => !line.deleted).map((line) => line.postId);
  const replies = withReplies ? await pickReplies(db, reader, shown) : new Map<string, string>();
  const [posts, people] = await Promise.all([
    loadPosts(db, reader.viewer, [...shown, ...replies.values(), ...withParents.values()]),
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
      const day = line.dueAt.toISOString().slice(0, 10);
      return [
        {
          kind: "deleted",
          key: ["deleted", what, line.wasLive ? "live" : "waiting", line.authorId, day].join(":"),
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
        pinned: line.id === pinnedId,
        parent: posts.get(withParents.get(line.postId) ?? "") ?? null,
        reply: reply && !isGone(reply) ? reply : null,
      },
    ];
  });
}
