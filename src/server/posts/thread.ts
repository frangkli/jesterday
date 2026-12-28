import { sql } from "kysely";

import type { Gone, Post } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { isWanted, loadReader } from "../feeds/rules.ts";
import { exact, readCursor, writeCursor } from "../page.ts";
import type { Viewer } from "../people/read.ts";
import { findPostOrNote, isGone, loadPosts, requirePost } from "./read.ts";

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

interface RepliesInput {
  id: string;
  sort: "relevant" | "recent" | "likes";
  /** Only the ones that whoever started the conversation hid. */
  only?: "hidden" | undefined;
  cursor?: string | undefined;
}

export async function listReplies(db: Database, viewer: Viewer, input: RepliesInput) {
  const { id } = input;
  const { authorId } = await findPostOrNote(db, viewer, id);
  const { replies, next } = await pageOfReplies(db, viewer, { ...input, authorId });
  const answers = await answersUnder(db, viewer, authorId, replies);
  const posts = await loadPosts(
    db,
    viewer,
    [...replies.map((reply) => reply.id), ...answers.values()].flat(),
  );
  return {
    items: replies.flatMap((reply) => {
      const post = posts.get(reply.id)!;
      const below = (answers.get(reply.id) ?? []).flatMap((answer) => {
        const found = posts.get(answer)!;
        return isGone(found) ? [] : [found];
      });
      if (isGone(post) && below.length === 0) return [];
      const direct = isGone(post) ? reply.answers : post.counts.replies;
      const all = below.reduce((sum, { counts }) => sum + counts.replies, direct);
      return { post, below, more: Math.max(0, all - below.length) };
    }),
    next,
    hidden: next === null ? await countHidden(db, viewer, id) : 0,
  };
}

async function countHidden(db: Database, viewer: Viewer, id: string) {
  const reader = await loadReader(db, viewer);
  const { rows } = await sql<{ count: number }>`
    SELECT count(*)::int AS count FROM posts
    WHERE parent_id = ${id} AND hidden_reply AND ${isWanted(reader, "posts")}
  `.execute(db);
  return rows[0]!.count;
}

interface ReplyLine {
  id: string;
  /** Only for a deleted reply: the first answer under it, and how many there are. */
  answer: string | null;
  answers: number;
}

/**
 * Pages of a list whose order changes while someone reads it. The cursor says when the first page
 * was read, and later pages leave out replies and likes from after that. So nothing moves to a
 * page that was already shown.
 */
async function pageOfReplies(
  db: Database,
  viewer: Viewer,
  { id, authorId, sort, only, cursor }: RepliesInput & { authorId: string },
) {
  const reader = await loadReader(db, viewer);
  const from = readCursor(cursor);
  const [, rankBefore, idBefore] = /^(\d+):(.{16})$/.exec(from?.id ?? "") ?? [];
  // Taking off the few that came after is much faster than counting all that came before. Most
  // replies have none, and on the first page nothing came after.
  const likes = from
    ? sql`(posts.likes - CASE posts.likes WHEN 0 THEN 0 ELSE (
        SELECT count(*) FROM likes WHERE post_id = posts.id AND created_at > clock.as_of
      ) END)`
    : sql`posts.likes`;
  const time = sql`extract(epoch FROM published_at)`;
  const rank = {
    // The author, people you follow and you come first. After that newer is better, and each time
    // the likes double is worth six hours.
    relevant: sql`(
      CASE WHEN posts.deleted_at IS NULL AND (
        author_id IN (${authorId}, ${viewer ?? ""}) OR EXISTS (
          SELECT FROM follows WHERE follower_id = ${viewer ?? ""} AND followed_id = posts.author_id
        )
      ) THEN 1e10 ELSE 0 END + ${time} + 6 * 3600 * ln((1 + ${likes})::float8) / ln(2::float8)
    )::bigint`,
    recent: sql`(${time} * 1e6)::bigint`,
    likes,
  }[sort];
  // The first answer to a deleted reply, or to a deleted one below it. The author's goes first.
  const underDeleted = sql`(
    WITH RECURSIVE answer AS (
      SELECT posts.id, posts.author_id, posts.quote_id, posts.published_at, posts.deleted_at
      WHERE posts.deleted_at <= posts.as_of
      UNION ALL
      SELECT below.id, below.author_id, below.quote_id, below.published_at, below.deleted_at
      FROM answer JOIN posts below ON below.parent_id = answer.id
      WHERE answer.deleted_at IS NOT NULL
    )
    SELECT answer.id, count(*) OVER ()::int AS total FROM answer
    WHERE ${isWanted(reader, "answer")}
    ORDER BY answer.author_id = ${authorId} DESC, answer.published_at, answer.id
    LIMIT 1
  )`;
  // In order first. Then all that comes after is only asked about one page, not thousands of replies.
  const { rows } = await sql<ReplyLine & { rank: string; asOf: string }>`
    SELECT posts.id, answer.id AS answer, coalesce(answer.total, 0) AS answers, rank,
      ${exact("posts.asOf")} AS as_of
    FROM (
      SELECT * FROM (
        SELECT id, author_id, quote_id, published_at, deleted_at, as_of, ${rank} AS rank
        FROM (SELECT ${from?.at ?? sql`now()`}::timestamptz AS as_of) AS clock CROSS JOIN posts
        WHERE parent_id = ${id} AND published_at <= as_of AND hidden_reply = ${only === "hidden"}
      ) AS reply
      WHERE ${rankBefore ? sql`(rank, id) < (${rankBefore}::numeric, ${idBefore})` : sql`true`}
      ORDER BY rank DESC, id DESC
    ) AS posts LEFT JOIN LATERAL ${underDeleted} answer ON true
    WHERE ${isWanted(reader, "posts")} OR answer.id IS NOT NULL
    ORDER BY rank DESC, posts.id DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = rows.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    replies: shown,
    next:
      rows.length > PAGE && last
        ? writeCursor({ at: last.asOf, id: `${last.rank}:${last.id}` })
        : null,
  };
}

/** Under each reply the author's first answer to it, or else the viewer's, then the first to that, and so on. */
async function answersUnder(db: Database, viewer: Viewer, authorId: string, replies: ReplyLine[]) {
  const answers = new Map<string, string[]>();
  if (replies.length === 0) return answers;
  const { rows } = await sql<{ reply: string; id: string }>`
    WITH RECURSIVE thread AS (
      SELECT reply, coalesce(answer, reply) COLLATE "C" AS id, num_nonnulls(answer) AS steps
      FROM unnest(${replies.map((reply) => reply.id)}::text[], ${replies.map((reply) => reply.answer)}::text[])
        AS start(reply, answer)
      UNION ALL
      SELECT thread.reply, answer.id, steps + 1 FROM thread CROSS JOIN LATERAL (
        SELECT posts.id FROM posts
        WHERE parent_id = thread.id AND author_id IN (${authorId}, ${viewer ?? ""})
          AND deleted_at IS NULL AND NOT hidden_reply
        ORDER BY author_id = ${authorId} DESC, published_at, posts.id LIMIT 1
      ) AS answer
      WHERE steps < ${MAX_BELOW}
    )
    SELECT reply, id FROM thread WHERE steps > 0 ORDER BY steps
  `.execute(db);
  for (const { reply, id } of rows) answers.set(reply, [...(answers.get(reply) ?? []), id]);
  return answers;
}
