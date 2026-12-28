import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { migrate } from "../scripts/migrate.ts";
import { createDatabase } from "./database.ts";

let database: Awaited<ReturnType<typeof createDatabase>>;
let client: pg.Client;
let newer: string;
beforeAll(async () => {
  database = await createDatabase();
  client = new pg.Client(database.url);
  await client.connect();
  newer = await mkdtemp(path.join(tmpdir(), "migrations-"));
  await cp("migrations", newer, { recursive: true });
});
afterAll(async () => {
  await client.end();
  await database.drop();
  await rm(newer, { recursive: true });
});

const hasTable = async (name: string) =>
  (await client.query("SELECT to_regclass($1) IS NOT NULL AS there", [name])).rows[0].there;

test("a migration that fails takes the ones before it along", async () => {
  await writeFile(path.join(newer, "8001_fine.sql"), "CREATE TABLE fine (id int)");
  await writeFile(path.join(newer, "8002_wrong.sql"), "ALTER TABLE nothing ADD x int");
  await expect(migrate(database.url, newer)).rejects.toThrow('relation "nothing" does not exist');
  expect(await hasTable("fine")).toBe(false);
});

test("an older version can start on what a newer one left", async () => {
  await rm(path.join(newer, "8002_wrong.sql"));
  expect(await migrate(database.url, newer)).toEqual(["8001_fine.sql"]);
  expect(await migrate(database.url)).toEqual([]);
  expect(await hasTable("fine")).toBe(true);
  expect(await migrate(database.url, newer)).toEqual([]);
});
