import { sql } from "kysely";

import type { Database } from "../db.ts";

/** Counts everything again for these posts and people, after many rows came or went at once. */
export async function recount(
  tx: Database,
  { posts, people }: { posts: string[]; people: string[] },
) {
  // Counters move while their row is locked, so once we hold the locks nobody else is counting.
  await sql`SELECT FROM posts WHERE id = ANY(${posts}) ORDER BY id DESC FOR NO KEY UPDATE`.execute(
    tx,
  );
  await sql`SELECT FROM users WHERE id = ANY(${people}) ORDER BY id FOR NO KEY UPDATE`.execute(tx);
  await sql`
    UPDATE posts SET
      replies = (SELECT count(*) FROM posts p WHERE p.parent_id = posts.id AND p.deleted_at IS NULL),
      reposts = (
        SELECT count(*) FROM posts p
        WHERE p.repost_of_id = posts.id AND p.published_at IS NOT NULL AND p.deleted_at IS NULL
      ),
      quotes = (
        SELECT count(*) FROM posts p
        WHERE p.quote_id = posts.id AND p.published_at IS NOT NULL AND p.deleted_at IS NULL
      ),
      likes = (SELECT count(*) FROM likes WHERE post_id = posts.id),
      saves = (SELECT count(*) FROM saves WHERE post_id = posts.id)
    WHERE id = ANY(${posts})`.execute(tx);
  await sql`
    UPDATE users SET
      followers = (SELECT count(*) FROM follows WHERE followed_id = users.id),
      following = (SELECT count(*) FROM follows WHERE follower_id = users.id),
      posts = (
        SELECT count(*) FROM posts
        WHERE author_id = users.id AND kind = 'post' AND published_at IS NOT NULL AND deleted_at IS NULL
      )
    WHERE id = ANY(${people})`.execute(tx);
}
