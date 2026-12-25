import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach } from "vite-plus/test";

import { connect, type Database } from "../src/server/db.ts";
import { searchable } from "../src/server/feeds/search.ts";
import type { StoredPart } from "../src/server/posts/parts.ts";
import { createDatabase } from "./database.ts";

/** A database for one test file, empty before every test. */
export function useDatabase() {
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
  beforeEach(() => sql`TRUNCATE users CASCADE`.execute(db));
  return {
    get db() {
      return db;
    },
  };
}

/** People whose id is their handle. */
export const addPeople = (db: Database, ...handles: string[]) =>
  db
    .insertInto("users")
    .values(handles.map((handle) => ({ id: handle, handle, name: handle })))
    .execute();

export const follow = (db: Database, followerId: string, ...followed: string[]) =>
  db
    .insertInto("follows")
    .values(followed.map((followedId) => ({ followerId, followedId })))
    .execute();

const HOUR = 3_600_000;
export const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR);

export const part = (text: string): StoredPart => ({ text, media: [], poll: null, link: null });

interface NewPost {
  id: string;
  by: string;
  text?: string;
  /** Hours since it was due. Negative for a post that still waits. */
  ago?: number;
  likes?: number;
  quotes?: string;
  answers?: string;
  /** The top of the conversation, when it is not `answers`. */
  root?: string;
  reposts?: string;
  /** Taken back while it waited, or after people had seen it. */
  deleted?: "waiting" | "live";
  media?: boolean;
}

/** Puts posts in the table as the publisher leaves them. */
export async function addPosts(db: Database, ...posts: NewPost[]) {
  await db
    .insertInto("posts")
    .values(
      posts.map(({ id, by, text = id, ago = 1, likes = 0, answers, reposts, ...post }) => {
        const due = hoursAgo(ago);
        const out = ago >= 0;
        return {
          id,
          authorId: by,
          kind: reposts ? "repost" : answers ? "reply" : "post",
          parts: JSON.stringify(reposts || post.deleted ? [] : [part(text)]),
          parentId: answers ?? null,
          rootId: answers ? (post.root ?? answers) : null,
          quoteId: post.quotes ?? null,
          repostOfId: reposts ?? null,
          writtenAt: new Date(due.getTime() - 30 * 24 * HOUR),
          dueAt: due,
          publishedAt: out ? due : null,
          deletedAt:
            post.deleted === undefined
              ? null
              : new Date(due.getTime() + (post.deleted === "live" ? HOUR / 60 : -HOUR)),
          likes,
          hasMedia: post.media ?? false,
          search: out && !reposts && !post.deleted ? searchable(text) : null,
        };
      }),
    )
    .execute();
}
