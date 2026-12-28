import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { createRouterClient } from "@orpc/server";
import { sql } from "kysely";
import pg from "pg";
import { expect } from "vite-plus/test";

import { router } from "#/server/api/router.ts";
import { BusEvent } from "#/server/bus.ts";
import { db, transact } from "#/server/db.ts";
import { signInAs } from "#/server/local/session.ts";
import { newKey } from "#/server/media/file.ts";
import { storage } from "#/server/media/storage.ts";
import type { StoredPart } from "#/server/posts/parts.ts";
import { publishDue } from "#/server/posts/publish.ts";
import { tellSome } from "#/server/posts/tell.ts";
import { newId } from "#/shared/id.ts";

import { createDatabase } from "./database.ts";

export const DAY = 86_400_000;
export const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

/** A fresh database with the real API in front of it. One per test file. */
export async function createWorld() {
  const { url, drop } = await createDatabase();
  const files = await mkdtemp(path.join(tmpdir(), "media-"));
  Object.assign(process.env, { DATABASE_URL: url, LOCAL_TOOLS: "true", MEDIA_DIR: files });

  const events: BusEvent[] = [];
  const listener = new pg.Client({ connectionString: url });
  listener.on("notification", ({ payload }) =>
    events.push(BusEvent.parse(JSON.parse(payload ?? ""))),
  );
  await listener.connect();
  await listener.query("LISTEN events");

  return {
    db: db(),
    url,

    async end() {
      await listener.end();
      await db().destroy();
      await drop();
      await rm(files, { recursive: true });
    },

    async person(handle: string) {
      const id = newId();
      await db().insertInto("users").values({ id, handle, name: handle, sample: true }).execute();
      return id;
    },

    /** The API as this person sees it, or as a visitor without an account. */
    as: (id: string | null, headers: Record<string, string> = {}) =>
      createRouterClient(router, {
        context: {
          headers: new Headers({
            ...(id === null ? {} : { cookie: signInAs(id).split(";")[0]! }),
            ...headers,
          }),
        },
      }),

    /** Already out, unless `waiting`. Skips every rule and tells nobody. */
    async post(
      authorId: string,
      {
        text = "Hello",
        waiting = false,
        ...more
      }: { text?: string; waiting?: boolean; parentId?: string; rootId?: string } = {},
    ) {
      const id = newId();
      const part: StoredPart = { text, media: [], poll: null, link: null };
      await db()
        .insertInto("posts")
        .values({
          id,
          authorId,
          kind: more.parentId ? "reply" : "post",
          parts: JSON.stringify([part]),
          dueAt: new Date(Date.now() + (waiting ? 1 : -1) * 30 * DAY),
          publishedAt: waiting ? null : new Date(),
          ...more,
        })
        .execute();
      if (more.parentId) {
        await sql`UPDATE posts SET replies = replies + 1 WHERE id = ${more.parentId}`.execute(db());
      } else if (!waiting) {
        await sql`UPDATE users SET posts = posts + 1 WHERE id = ${authorId}`.execute(db());
      }
      return id;
    },

    /** What someone says under a new post of someone else. */
    async answer(authorId: string, to: string) {
      const root = await this.post(to);
      return this.post(authorId, { parentId: root, rootId: root });
    },

    /** An upload that nobody has used yet. Without a file, it is one that failed. */
    async upload(ownerId: string, kind: "image" | "gif" | "video" = "image", file = true) {
      const type = ({ image: "image/webp", gif: "image/gif", video: "video/mp4" } as const)[kind];
      const [id, key] = [newId(), newKey(type)];
      if (file) await storage().save(key, type, new Uint8Array([1]));
      await db()
        .insertInto("media")
        .values({ id, ownerId, kind, type, key, bytes: 1, width: 400, height: 300 })
        .execute();
      return { id, key };
    },

    /** Lets years go by for everything that waits, then publishes it and tells everyone. */
    async publish() {
      // Locked in the order the app uses, so that tests can do this while other things happen.
      const age = sql`
        WITH waiting AS (
          SELECT id FROM posts WHERE published_at IS NULL ORDER BY id DESC FOR UPDATE
        )
        UPDATE posts SET due_at = due_at - interval '2 years' FROM waiting
        WHERE posts.id = waiting.id`;
      await transact(db(), (tx) => age.execute(tx));
      const count = await publishDue(db());
      while (await tellSome(db()));
      return count;
    },

    /** What was announced since the last call. */
    async heard() {
      // Postgres delivers what is pending before it answers a query.
      await listener.query("SELECT 1");
      return events.splice(0);
    },

    /** Kinds of notifications by the handle of who got them, such as "ann: like by bob". */
    async told() {
      const { rows } = await sql<{ line: string }>`
        SELECT owner.handle || ': ' || kind || coalesce(' by ' || actor.handle, '') AS line
        FROM notifications JOIN users owner ON owner.id = user_id
        LEFT JOIN users actor ON actor.id = actor_id
        ORDER BY line`.execute(db());
      return rows.map((row) => row.line);
    },

    /** Every counter must equal what it counts. */
    async expectRightCounts() {
      const { rows } = await sql<{ id: string; stored: object; real: object }>`
        SELECT id,
          json_build_object('replies', replies, 'reposts', reposts, 'quotes', quotes, 'likes', likes, 'saves', saves) AS stored,
          json_build_object(
            'replies', (SELECT count(*) FROM posts p WHERE p.parent_id = posts.id AND p.deleted_at IS NULL),
            'reposts', (SELECT count(*) FROM posts p WHERE p.repost_of_id = posts.id AND p.published_at IS NOT NULL AND p.deleted_at IS NULL),
            'quotes', (SELECT count(*) FROM posts p WHERE p.quote_id = posts.id AND p.published_at IS NOT NULL AND p.deleted_at IS NULL),
            'likes', (SELECT count(*) FROM likes WHERE post_id = posts.id),
            'saves', (SELECT count(*) FROM saves WHERE post_id = posts.id)
          ) AS real
        FROM posts
        UNION ALL
        SELECT id, json_build_object('posts', posts, 'followers', followers, 'following', following),
          json_build_object(
            'posts', (SELECT count(*) FROM posts WHERE author_id = users.id AND kind = 'post' AND published_at IS NOT NULL AND deleted_at IS NULL),
            'followers', (SELECT count(*) FROM follows WHERE followed_id = users.id),
            'following', (SELECT count(*) FROM follows WHERE follower_id = users.id)
          )
        FROM users`.execute(db());
      expect(rows.map(({ id, stored }) => [id, stored])).toEqual(
        rows.map(({ id, real }) => [id, real]),
      );
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
