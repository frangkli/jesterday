import { sql } from "kysely";

import type { Notification } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { announce } from "./bus.ts";
import type { Database } from "./db.ts";

export interface Notice {
  to: string;
  kind: Notification["kind"];
  /**
   * Who did it. Null when time did: your own post went out, or your own poll ended. Yourself for
   * `published` means that your repost went out.
   */
  actorId: string | null;
  /**
   * The post it opens. For `like` and `repost` the one that was liked or reposted, for `reply`,
   * `mention`, `quote`, `tag` and `post` the new one. Null only for `follow`.
   */
  postId: string | null;
}

/** Nobody means more people than this in one post or reply, but someone could name them. */
export const MOST_TOLD = 10;

/**
 * Writes notifications and tells their owners' open pages, inside your transaction. Leaves out
 * what someone did to their own post, people who blocked or muted the actor or were blocked by
 * them, conversations someone muted, and what they were told before. Several notices to one person by one
 * actor about one post become one: put the strongest reason first.
 */
export async function notify(tx: Database, notices: readonly Notice[]) {
  if (notices.length === 0) return;
  const rows = notices.map((notice, position) => ({ ...notice, id: newId(), position }));
  const { rows: told } = await sql<{ to: string }>`
    WITH notice AS (
      SELECT DISTINCT ON ("to", "actorId", "postId") *
      FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        AS notice(id text, "to" text, kind text, "actorId" text, "postId" text, position int)
      ORDER BY "to", "actorId", "postId", position
    ), told AS (
      INSERT INTO notifications (id, user_id, kind, actor_id, post_id)
      SELECT id, "to", kind, "actorId", "postId" FROM notice
      WHERE ("to" IS DISTINCT FROM "actorId" OR kind = 'published')
        AND NOT EXISTS (
          SELECT FROM blocks
          WHERE (blocker_id = "to" AND blocked_id = "actorId")
             OR (blocker_id = "actorId" AND blocked_id = "to")
        )
        AND NOT EXISTS (SELECT FROM mutes WHERE muter_id = "to" AND muted_id = "actorId")
        AND NOT EXISTS (
          SELECT FROM muted_conversations
          JOIN posts ON muted_conversations.root_id = coalesce(posts.root_id, posts.id)
          WHERE muted_conversations.user_id = "to" AND posts.id = "postId"
        )
        -- Those who asked to hear of every post come last, when some were already told that it names them.
        AND (kind <> 'post' OR NOT EXISTS (
          SELECT FROM notifications earlier
          WHERE earlier.user_id = "to" AND earlier.kind IN ('quote', 'mention', 'tag')
            AND earlier.actor_id = "actorId" AND earlier.post_id = "postId"
        ))
      ON CONFLICT DO NOTHING
      RETURNING user_id
    )
    SELECT DISTINCT user_id AS "to" FROM told
  `.execute(tx);
  await announce(tx, ...told.map(({ to }) => ({ kind: "inbox" as const, to })));
}
