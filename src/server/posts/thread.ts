import { sql } from "kysely";

import type { Gone, Post } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { isWanted, loadReader } from "../feeds/rules.ts";
import { exact, readCursor, writeCursor } from "../page.ts";
import type { Viewer } from "../people/read.ts";
import { findPost, isGone, loadPosts, requirePost } from "./read.ts";

const PAGE = 20;
/** Longer conversations start in the middle. The reader opens the first one shown to go further up. */
const MAX_ABOVE = 100;
/** How many answers continue a reply in place. */
const MAX_BELOW = 3;

/** A post, and for a reply the conversation that led to it, oldest first. */
export async function loadThread(
  db: Database,
  viewer: Viewer,
  id: string,
): Promise<{ post: Post; above: (Post | Gone)[] }> {
  const post = await requirePost(db, viewer, id);
  if (!post.replyTo) return { post, above: [] };
  const { rows } = await sql<{ id: string }>`
    WITH RECURSIVE above AS (
      SELECT parent_id AS id, 1 AS steps FROM posts WHERE id = ${id}
      UNION ALL
      SELECT posts.parent_id, steps + 1 FROM above JOIN posts ON posts.id = above.id
      WHERE posts.parent_id IS NOT NULL AND steps < ${MAX_ABOVE}
    )
    SELECT id FROM above ORDER BY steps DESC
  `.execute(db);
  const posts = await loadPosts(
    db,
    viewer,
    rows.map((row) => row.id),
  );
  return { post, above: rows.map((row) => posts.get(row.id)!) };
}

type Sort = "relevant" | "recent" | "likes";

export async function listReplies(
  db: Database,
  viewer: Viewer,
  { id, sort, cursor }: { id: string; sort: Sort; cursor?: string | undefined },
) {
  const { authorId } = await findPost(db, viewer, id);
  const { ids, next } = await pageOfReplies(db, viewer, { id, authorId, sort, cursor });
  const answers = await answersUnder(db, authorId, ids);
  const posts = await loadPosts(db, viewer, [...ids, ...answers.values()].flat());
  const readable = (wanted: string[]) =>
    wanted.flatMap((one) => {
      const post = posts.get(one)!;
      return isGone(post) ? [] : [post];
    });
  return {
    items: ids.flatMap((reply) =>
      readable([reply]).map((post) => {
        const below = readable(answers.get(reply) ?? []);
        const all = [post, ...below].reduce((sum, { counts }) => sum + counts.replies, 0);
        return { post, below, more: Math.max(0, all - below.length) };
      }),
    ),
    next,
  };
}

/**
 * Pages of a list whose order changes while someone reads it. The cursor says when the first page
 * was read, and later pages leave out replies and likes from after that. So nothing moves to a
 * page that was already shown.
 */
async function pageOfReplies(
  db: Database,
  viewer: Viewer,
  {
    id,
    authorId,
    sort,
    cursor,
  }: { id: string; authorId: string; sort: Sort; cursor?: string | undefined },
) {
  const reader = await loadReader(db, viewer);
  const from = readCursor(cursor);
  const [, rankBefore, idBefore] = /^(\d+):(.{16})$/.exec(from?.id ?? "") ?? [];
  // Taking off the few that came after is much faster than counting all that came before.
  const likes = sql`(posts.likes - (
    SELECT count(*) FROM likes WHERE post_id = posts.id AND created_at > clock.as_of
  ))`;
  const time = sql`extract(epoch FROM published_at)`;
  const rank = {
    // The author, people you follow and you come first. After that newer is better, and each time
    // the likes double is worth six hours.
    relevant: sql`(
      CASE WHEN author_id IN (${authorId}, ${viewer ?? ""}) OR EXISTS (
        SELECT FROM follows WHERE follower_id = ${viewer ?? ""} AND followed_id = posts.author_id
      ) THEN 1e10 ELSE 0 END + ${time} + 6 * 3600 * ln((1 + ${likes})::float8) / ln(2::float8)
    )::bigint`,
    recent: sql`(${time} * 1e6)::bigint`,
    likes,
  }[sort];
  const { rows } = await sql<{ id: string; rank: string; asOf: string }>`
    SELECT id, rank, ${exact("reply.asOf")} AS as_of FROM (
      SELECT posts.id, ${rank} AS rank, clock.as_of
      FROM posts, (SELECT ${from?.at ?? sql`now()`}::timestamptz AS as_of) AS clock
      WHERE parent_id = ${id} AND published_at <= clock.as_of AND ${isWanted(reader, "posts")}
    ) AS reply
    WHERE ${rankBefore ? sql`(rank, id) < (${rankBefore}::numeric, ${idBefore})` : sql`true`}
    ORDER BY rank DESC, id DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = rows.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    ids: shown.map((row) => row.id),
    next:
      rows.length > PAGE && last
        ? writeCursor({ at: last.asOf, id: `${last.rank}:${last.id}` })
        : null,
  };
}

/** Under each reply, the author's first answer to it, their first answer to that, and so on. */
async function answersUnder(db: Database, authorId: string, ids: string[]) {
  const answers = new Map<string, string[]>();
  if (ids.length === 0) return answers;
  const { rows } = await sql<{ reply: string; id: string }>`
    WITH RECURSIVE thread AS (
      SELECT id AS reply, id, 0 AS steps FROM posts WHERE id = ANY(${ids})
      UNION ALL
      SELECT thread.reply, answer.id, steps + 1 FROM thread CROSS JOIN LATERAL (
        SELECT posts.id FROM posts
        WHERE parent_id = thread.id AND author_id = ${authorId} AND deleted_at IS NULL
        ORDER BY published_at, posts.id LIMIT 1
      ) AS answer
      WHERE steps < ${MAX_BELOW}
    )
    SELECT reply, id FROM thread WHERE steps > 0 ORDER BY steps
  `.execute(db);
  for (const { reply, id } of rows) answers.set(reply, [...(answers.get(reply) ?? []), id]);
  return answers;
}
