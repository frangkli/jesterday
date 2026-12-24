import { sql } from "kysely";

import type { Database } from "../db.ts";
import { publishDue } from "../posts/publish.ts";

/** Makes everything in the database older, as if we had waited, and publishes what is due by then. */
export async function skipDays(db: Database, days: number) {
  const start = await db.transaction().execute(async (tx) => {
    // From the catalog, so that a new table is covered without a change here.
    const { rows } = await sql<{ table: string; columns: string[] }>`
      SELECT c.table_name AS "table", array_agg(c.column_name::text) AS columns
      FROM information_schema.columns c
      JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public'
        AND c.data_type = 'timestamp with time zone'
        AND t.table_type = 'BASE TABLE'
      GROUP BY c.table_name`.execute(tx);
    for (const { table, columns } of rows) {
      const older = columns.map(
        (column) =>
          sql`${sql.id(column)} = ${sql.id(column)} - make_interval(hours => ${days * 24})`,
      );
      await sql`UPDATE ${sql.table(table)} SET ${sql.join(older)}`.execute(tx);
    }
    const clock = await sql<{ now: Date }>`SELECT clock_timestamp() AS now`.execute(tx);
    return clock.rows[0]!.now;
  });
  // The publisher may be holding some of them, so ask until none is left.
  do await publishDue(db);
  while (await isAnythingDue(db));
  await db.transaction().execute((tx) => spreadOut(tx, start));
}

const isAnythingDue = (db: Database) =>
  db
    .selectFrom("posts")
    .select("id")
    .where("publishedAt", "is", null)
    .where("dueAt", "<=", sql<Date>`now()`)
    .limit(1)
    .executeTakeFirst();

/** What went out since `start` gets the moment it was due, or a whole month would be minutes old. */
async function spreadOut(tx: Database, start: Date) {
  await sql`
    WITH late AS (
      UPDATE posts SET published_at = due_at, poll_closes_at = poll_closes_at - (published_at - due_at)
      WHERE published_at >= ${start} AND kind <> 'reply'
      RETURNING id, author_id, repost_of_id, due_at
    ), tag AS (
      UPDATE hashtags SET published_at = late.due_at FROM late WHERE hashtags.post_id = late.id
    )
    UPDATE notifications SET created_at = late.due_at FROM late
    WHERE notifications.created_at >= ${start} AND (
      notifications.post_id = late.id
      OR (notifications.post_id = late.repost_of_id AND notifications.actor_id = late.author_id)
    )`.execute(tx);
}
