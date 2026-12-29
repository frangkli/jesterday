import { sql } from "kysely";

import type { Counts } from "#/shared/contract.ts";

import { announce } from "../bus.ts";
import type { Database } from "../db.ts";

interface CountChange {
  id: string;
  replies?: number;
  reposts?: number;
  quotes?: number;
  likes?: number;
}

/**
 * Adds to what posts count and tells open pages the new numbers. Those are right even when many
 * people act at once: each update waits for the one before it to commit, and Postgres sends
 * announcements in the order of the commits.
 */
export async function addCounts(tx: Database, changes: readonly CountChange[]) {
  if (changes.length === 0) return [];
  const { rows } = await sql<Counts & { id: string }>`
    WITH change AS (
      SELECT id, sum(replies) AS replies, sum(reposts) AS reposts,
        sum(quotes) AS quotes, sum(likes) AS likes
      FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb)
        AS change(id text, replies int, reposts int, quotes int, likes int)
      GROUP BY id
    )
    UPDATE posts SET
      replies = posts.replies + coalesce(change.replies, 0),
      reposts = posts.reposts + coalesce(change.reposts, 0),
      quotes = posts.quotes + coalesce(change.quotes, 0),
      likes = posts.likes + coalesce(change.likes, 0)
    FROM change WHERE posts.id = change.id
    RETURNING posts.id, posts.replies, posts.reposts, posts.quotes, posts.likes, posts.saves, posts.views
  `.execute(tx);
  await announce(
    tx,
    ...rows.map(({ id, replies, reposts, quotes, likes }) => ({
      kind: "counts" as const,
      id,
      counts: { replies, reposts, quotes, likes },
    })),
  );
  return rows;
}
