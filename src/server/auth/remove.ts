import { sql } from "kysely";

import { type Database, transact } from "../db.ts";
import { letGo, removeFiles } from "../media/storage.ts";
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
  const files = await transact(db, async (tx) => {
    await lockAround(tx, ids);
    // From here on nobody can add a post, a like or a follow that points at them.
    await sql`SELECT FROM users WHERE id = ANY(${ids}) ORDER BY id FOR UPDATE`.execute(tx);
    const others = await findOthers(tx, ids);
    const { rows } = await sql<{ key: string | null }>`
      SELECT unnest(ARRAY[key, small_key]) AS key FROM media WHERE owner_id = ANY(${ids})
      UNION SELECT unnest(ARRAY[avatar, photo, banner]) FROM users WHERE id = ANY(${ids})`.execute(
      tx,
    );
    await tx.deleteFrom("users").where("id", "in", ids).execute();
    await recount(tx, others);
    const gone = await letGo(
      tx,
      rows.map(({ key }) => key),
    );
    await beforeCommit?.();
    return gone;
  });
  await removeFiles(db, files);
}

/** Posts and people of others whose numbers these people are part of. */
async function findOthers(tx: Database, ids: string[]) {
  const { rows } = await sql<{ posts: string[]; people: string[] }>`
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
      ) AS people`.execute(tx);
  return rows[0]!;
}

/**
 * Takes hold of everything that will change, in the order that everyone else does: posts that wait,
 * which the publisher may have in its hands, then other posts from new to old, then people.
 */
async function lockAround(tx: Database, ids: string[]) {
  const { posts, people } = await findOthers(tx, ids);
  await sql`
    SELECT FROM posts
    WHERE author_id = ANY(${ids}) OR id = ANY(${posts})
      OR repost_of_id IN (SELECT id FROM posts WHERE author_id = ANY(${ids}))
    ORDER BY published_at IS NOT NULL, id DESC FOR UPDATE`.execute(tx);
  await sql`SELECT FROM users WHERE id = ANY(${[...ids, ...people]}) ORDER BY id FOR NO KEY UPDATE`.execute(
    tx,
  );
}
