import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createDatabase } from "../../../test/database.ts";
import { connect, type Database } from "../db.ts";
import { sampleViewer, signInAs } from "./session.ts";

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
