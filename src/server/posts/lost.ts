import { sql } from "kysely";

/**
 * True for a repost of something its author can't see any more, because it was deleted or because one
 * of the two blocked the other. It doesn't go out, and leaves no note: its author deleted nothing.
 */
export const isLost = sql<boolean>`EXISTS (
  SELECT FROM posts original WHERE original.id = posts.repost_of_id AND (
    original.deleted_at IS NOT NULL OR EXISTS (
      SELECT FROM blocks WHERE (blocker_id, blocked_id) IN (
        (posts.author_id, original.author_id), (original.author_id, posts.author_id)
      )
    )
  )
)`;
