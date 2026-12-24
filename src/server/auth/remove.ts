import { sql } from "kysely";

import type { Database } from "../db.ts";
import { removeFiles } from "../media/storage.ts";
import { recount } from "./recount.ts";

/**
 * Removes people and everything they made. What others counted because of them is counted again.
 * When `beforeCommit` fails, nothing is removed.
 */
export async function removePeople(
  db: Database,
  ids: string[],
  beforeCommit?: () => Promise<void>,
) {
  const files = await db.transaction().execute(async (tx) => {
    // From here on nobody can add a post, a like or a follow that points at them.
    await sql`SELECT FROM users WHERE id = ANY(${ids}) ORDER BY id FOR UPDATE`.execute(tx);
    const { rows: touched } = await sql<{
      posts: string[];
      people: string[];
      files: (string | null)[];
    }>`
      SELECT
        ARRAY(
          SELECT id FROM posts WHERE author_id <> ALL(${ids}) AND id IN (
            SELECT post_id FROM likes WHERE user_id = ANY(${ids})
            UNION SELECT post_id FROM saves WHERE user_id = ANY(${ids})
            UNION SELECT unnest(ARRAY[parent_id, quote_id, repost_of_id]) FROM posts WHERE author_id = ANY(${ids})
          )
        ) AS posts,
        ARRAY(
          SELECT followed_id FROM follows WHERE follower_id = ANY(${ids}) AND followed_id <> ALL(${ids})
          UNION SELECT follower_id FROM follows WHERE followed_id = ANY(${ids}) AND follower_id <> ALL(${ids})
        ) AS people,
        ARRAY(
          SELECT unnest(ARRAY[key, small_key]) FROM media WHERE owner_id = ANY(${ids})
          UNION SELECT unnest(ARRAY[avatar, banner]) FROM users WHERE id = ANY(${ids})
        ) AS files`.execute(tx);
    await tx.deleteFrom("users").where("id", "in", ids).execute();
    await recount(tx, touched[0]!);
    await beforeCommit?.();
    return touched[0]!.files.filter((key) => key !== null);
  });
  await removeFiles(files);
}
