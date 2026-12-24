import { sql } from "kysely";

import type { Database } from "../db.ts";
import { BATCH, publishDue } from "../posts/publish.ts";

/**
 * Makes everything in the database older, as if we had waited, and publishes what is due by then.
 * The columns come from the catalog, so a new table is covered without a change here.
 */
export async function skipDays(db: Database, days: number) {
  await db.transaction().execute(async (tx) => {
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
  });
  while ((await publishDue(db)) === BATCH);
}
