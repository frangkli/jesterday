import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { Kysely, PostgresDialect, sql } from "kysely";
import { type Migration, Migrator } from "kysely/migration";
import pg from "pg";

import { envOrExit } from "#/server/env.ts";

/**
 * Applies migrations/*.sql in name order, all of them or none. Kysely takes a database lock, so two
 * runs at once are safe.
 */
export async function migrate(
  connectionString: string,
  dir = path.join(import.meta.dirname, "../migrations"),
) {
  const pool = new pg.Pool({ connectionString, options: "-c lock_timeout=10s" });
  const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool }) });
  const migrator = new Migrator({
    db,
    provider: {
      async getMigrations() {
        const names = (await readdir(dir)).filter((name) => name.endsWith(".sql"));
        const load = async (name: string): Promise<[string, Migration]> => {
          const text = await readFile(path.join(dir, name), "utf8");
          return [
            name,
            {
              up: async (tx) => {
                await sql.raw(text).execute(tx);
              },
            },
          ];
        };
        // Going back to an older version leaves what a newer one did to the database, which has to
        // suit both anyway. Kysely wants to hear of every migration there was.
        const { rows } = await sql<{ name: string }>`SELECT name FROM kysely_migration`.execute(db);
        const newer = rows.map(({ name }): [string, Migration] => [name, { async up() {} }]);
        return Object.fromEntries([...newer, ...(await Promise.all(names.map(load)))]);
      },
    },
  });
  try {
    const { error, results = [] } = await migrator.migrateToLatest();
    if (error) throw error;
    return results.map((result) => result.migrationName);
  } finally {
    await db.destroy();
  }
}

const REFUSED = `
It keeps the first password it got. Put that one back into .env, or make it take the new one:
  docker compose exec postgres psql -U postgres -c '\\password site'`;

if (import.meta.main) {
  // Looks at all settings, not only the one it needs. This runs first, and what would stop the site
  // had better stop it now, while the version before it still runs.
  const { DATABASE_URL, DATABASE_PASSWORD } = envOrExit();
  try {
    const applied = await migrate(DATABASE_URL);
    console.log(applied.length > 0 ? `Applied ${applied.join(", ")}` : "Already up to date");
  } catch (error) {
    const answer = error instanceof pg.DatabaseError ? error : undefined;
    console.error("The database is as it was, because this went wrong:");
    // Without what else Postgres says: that can be a whole row, such as a post that waits.
    console.error(answer?.message ?? error);
    if (answer?.code === "28P01" && DATABASE_PASSWORD) console.error(REFUSED);
    process.exitCode = 1;
  }
}
