import { randomUUID } from "node:crypto";

import pg from "pg";
import { inject } from "vite-plus/test";

declare module "vite-plus/test" {
  export interface ProvidedContext {
    postgres: { admin: string; template: string };
  }
}

export function urlFor(server: string, database: string) {
  const url = new URL(server);
  url.pathname = `/${database}`;
  return url.href;
}

export async function admin(url: string, sql: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/** A fresh migrated database, copied from the template that global-setup.ts prepared. */
export async function createDatabase() {
  const { admin: adminUrl, template } = inject("postgres");
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await admin(adminUrl, `CREATE DATABASE ${name} TEMPLATE ${template}`);
  return {
    url: urlFor(adminUrl, name),
    drop: () => admin(adminUrl, `DROP DATABASE ${name} WITH (FORCE)`),
  };
}
