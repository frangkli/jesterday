import { cp, rm } from "node:fs/promises";

import type { FullConfig } from "@playwright/test";
import { sql } from "kysely";

import { connect } from "#/server/db.ts";

import { seed } from "../scripts/seed.ts";
import { requireBuild } from "../test/build.ts";
import { copy, createEmpty, drop } from "../test/postgres.ts";
import { requireFree, startApp } from "./app.ts";
import { place, placeOf } from "./place.ts";

/** Starts a site for every worker, each with fresh sample data that no other test touches. */
export default async function setup({ workers }: FullConfig) {
  requireBuild();
  const places = Array.from({ length: workers }, (_, worker) => placeOf(worker));
  // Before anything is removed: whoever is there may be another test run, with these same databases.
  await Promise.all(places.map(({ port }) => requireFree(port)));
  const clear = () =>
    Promise.all(
      places.flatMap(({ name, env }) => [
        drop(name),
        rm(env.MEDIA_DIR, { recursive: true, force: true }),
      ]),
    );
  await clear();

  await createEmpty(place.name);
  const db = connect(place.env.DATABASE_URL);
  await seed(db);
  // A sample post that goes out by itself would move the page under a test.
  await sql`UPDATE posts SET due_at = due_at + interval '1 day' WHERE published_at IS NULL`.execute(
    db,
  );
  await db.destroy();
  await Promise.all(
    places
      .slice(1)
      .flatMap(({ name, env }) => [
        copy(place.name, name),
        cp(place.env.MEDIA_DIR, env.MEDIA_DIR, { recursive: true }),
      ]),
  );
  const apps = await Promise.all(places.map(({ port, env }) => startApp(port, env)));
  return async () => {
    await Promise.all(apps.map((app) => app.stop()));
    await clear();
  };
}
