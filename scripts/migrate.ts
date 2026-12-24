import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { Kysely, PostgresDialect, sql } from "kysely";
import { type Migration, Migrator } from "kysely/migration";
import pg from "pg";

/** Applies migrations/*.sql in name order. Kysely takes a database lock, so two runs at once are safe. */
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
        return Object.fromEntries(await Promise.all(names.map(load)));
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

if (import.meta.main) {
  const applied = await migrate(process.env.DATABASE_URL!);
  console.log(applied.length > 0 ? `Applied ${applied.join(", ")}` : "Already up to date");
}
