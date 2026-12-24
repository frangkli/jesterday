import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createDatabase } from "../../../test/database.ts";
import { connect, type Database } from "../db.ts";
import type { StoredPart } from "../posts/parts.ts";
import { sampleViewer, signInAs } from "./session.ts";
import { skipDays } from "./skip.ts";

const DAY = 86_400_000;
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

/** Written now, to go out in this many days. */
async function write(authorId: string, days: number) {
  const id = newId();
  const part: StoredPart = {
    text: "Hello #later",
    media: [],
    poll: { options: ["a", "b"], minutes: 60 },
    link: null,
  };
  const dueAt = new Date(Date.now() + days * DAY);
  await db
    .insertInto("posts")
    .values({ id, authorId, kind: "post", parts: JSON.stringify([part]), dueAt })
    .execute();
  return { id, dueAt: dueAt.getTime() };
}

test("skipping moves every time back, and what went out meanwhile did so on its own day", async () => {
  const author = await addPerson("skipper", true);
  const [soon, later] = [await write(author, 10), await write(author, 40)];
  const skipped = await skipDays(db, 30);
  const posts = await db
    .selectFrom("posts")
    .select(["id", "dueAt", "publishedAt", "pollClosesAt", "deletedAt"])
    .orderBy("dueAt")
    .execute();
  const out = soon.dueAt - 30 * DAY;
  expect(skipped).toEqual([{ postId: soon.id, authorId: author, what: "post", at: new Date(out) }]);
  expect(posts).toEqual([
    {
      id: soon.id,
      dueAt: new Date(out),
      publishedAt: new Date(out),
      pollClosesAt: new Date(out + 3_600_000),
      deletedAt: null,
    },
    {
      id: later.id,
      dueAt: new Date(later.dueAt - 30 * DAY),
      publishedAt: null,
      pollClosesAt: null,
      deletedAt: null,
    },
  ]);
  const tag = await db.selectFrom("hashtags").select("publishedAt").execute();
  expect(tag).toEqual([{ publishedAt: new Date(out) }]);
  const told = await db
    .selectFrom("notifications")
    .select("createdAt")
    .where("kind", "=", "published")
    .execute();
  expect(told).toEqual([{ createdAt: new Date(out) }]);
});
