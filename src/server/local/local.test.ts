import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createDatabase } from "../../../test/database.ts";
import { connect, type Database } from "../db.ts";
import { sampleViewer, signInAs } from "./session.ts";
import { skipDays } from "./skip.ts";

let database: Awaited<ReturnType<typeof createDatabase>>;
let db: Database;
beforeAll(async () => {
  database = await createDatabase();
  db = connect(database.url);
});
afterAll(async () => {
  await db.destroy();
  await database.drop();
});

const addPerson = async (handle: string, sample: boolean) => {
  const id = newId();
  await db.insertInto("users").values({ id, handle, name: handle, sample }).execute();
  return id;
};
const asking = (id: string) => new Headers({ cookie: `a=b; ${signInAs(id).split(";")[0]}; c=d` });

test("the cookie only ever stands for a sample person", async () => {
  const [sample, real] = [await addPerson("sample_one", true), await addPerson("real_one", false)];
  expect(await sampleViewer(db, asking(sample))).toBe(sample);
  expect(await sampleViewer(db, asking(real))).toBeNull();
  expect(await sampleViewer(db, new Headers())).toBeNull();
});

test("skipping moves every time back by whole days and leaves empty ones empty", async () => {
  const authorId = await addPerson("skipper", true);
  const [writtenAt, dueAt] = [new Date("2026-03-01T12:00:00Z"), new Date("2030-03-31T12:00:00Z")];
  const id = newId();
  await db
    .insertInto("posts")
    .values({ id, authorId, kind: "post", parts: "[]", writtenAt, dueAt })
    .execute();
  await skipDays(db, 30);
  const post = await db
    .selectFrom("posts")
    .select(["writtenAt", "dueAt", "publishedAt", "deletedAt"])
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  expect(post).toEqual({
    writtenAt: new Date("2026-01-30T12:00:00Z"),
    dueAt: new Date("2030-03-01T12:00:00Z"),
    publishedAt: null,
    deletedAt: null,
  });
});
