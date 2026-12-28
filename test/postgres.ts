import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import pg from "pg";

import { migrate } from "../scripts/migrate.ts";

/**
 * Where this machine has Postgres. From the settings of a developer we take nothing else: with their
 * keys for Clerk, a test would try something different than it does for others.
 */
function findPostgres() {
  const files = [".env.development.local", ".env.development"].filter((file) => existsSync(file));
  const given = [process.env, ...files.map((file) => parseEnv(readFileSync(file, "utf8")))];
  const url = given.find(({ DATABASE_URL }) => DATABASE_URL)?.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");
  return url;
}

/** The address of another database in the same place. */
export function urlOf(database: string) {
  const url = new URL(findPostgres());
  url.pathname = `/${database}`;
  return url.href;
}

/** For what can't be done from inside the database it is about. */
export async function admin(statement: string) {
  const client = new pg.Client(urlOf("postgres"));
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

export const drop = (database: string) => admin(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);

/** An empty database with all tables. */
export async function createEmpty(database: string) {
  await drop(database);
  await admin(`CREATE DATABASE ${database}`);
  await migrate(urlOf(database));
}

/** Quicker than making the tables again. Nobody may be connected to the one it copies. */
export const copy = (from: string, to: string) => admin(`CREATE DATABASE ${to} TEMPLATE ${from}`);
