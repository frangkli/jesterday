import { expressionBuilder, type RawBuilder, sql } from "kysely";

import type { FeedPage } from "#/shared/contract.ts";

import { type Database, exact, readCursor, writeCursor } from "../db.ts";
import { forbidden } from "../errors.ts";
import { loadCards, notBlocked, type Viewer } from "../people/read.ts";
import type { DB } from "../schema.gen.ts";
import { findPost, isGone, loadPosts } from "./read.ts";

const PAGE = 30;

/** Leaves out people the viewer muted, and those where either blocked the other. */
export const isWelcome = (viewer: Viewer, column: string) => sql<boolean>`(
  ${notBlocked(viewer, column)(expressionBuilder<DB>())} AND NOT EXISTS (
    SELECT FROM mutes WHERE muter_id = ${viewer ?? ""} AND muted_id = ${sql.ref(column)}
  )
)`;

interface Source {
  from: RawBuilder<unknown>;
  where: RawBuilder<boolean>;
  /** The columns that say what to list and since when. */
  id: string;
  at: string;
}

/** One page of ids, the latest first. */
async function pageOfIds(
  db: Database,
  cursor: string | undefined,
  { from, where, id, at }: Source,
) {
  const after = readCursor(cursor);
  const { rows } = await sql<{ id: string; at: string }>`
    SELECT ${sql.ref(id)} AS id, ${exact(at)} AS at FROM ${from}
    WHERE ${where} AND ${
      after ? sql`(${sql.ref(at)}, ${sql.ref(id)}) < (${after.at}, ${after.id})` : sql`true`
    }
    ORDER BY ${sql.ref(at)} DESC, ${sql.ref(id)} DESC
    LIMIT ${PAGE + 1}
  `.execute(db);
  const shown = rows.slice(0, PAGE);
  const last = shown.at(-1);
  return {
    ids: shown.map((row) => row.id),
    next: rows.length > PAGE && last ? writeCursor(last) : null,
  };
}

async function pageOfPosts(
  db: Database,
  viewer: Viewer,
  cursor: string | undefined,
  source: Source,
): Promise<FeedPage> {
  const asOf = new Date().toISOString();
  const { ids, next } = await pageOfIds(db, cursor, source);
  const posts = await loadPosts(db, viewer, ids);
  const rows = ids.flatMap((id): FeedPage["rows"] => {
    const post = posts.get(id)!;
    if (isGone(post)) return [];
    return [
      { kind: "post", key: id, post, repostedBy: null, pinned: false, parent: null, reply: null },
    ];
  });
  return { rows, next, asOf };
}

export async function listQuotes(
  db: Database,
  viewer: Viewer,
  { id, cursor }: { id: string; cursor?: string | undefined },
) {
  await findPost(db, viewer, id);
  return pageOfPosts(db, viewer, cursor, {
    from: sql`posts`,
    where: sql`quote_id = ${id} AND published_at IS NOT NULL AND deleted_at IS NULL
      AND ${isWelcome(viewer, "posts.authorId")}`,
    id: "posts.id",
    at: "posts.publishedAt",
  });
}

export const listSaved = (db: Database, viewer: string, cursor: string | undefined) =>
  pageOfPosts(db, viewer, cursor, {
    from: sql`saves JOIN posts ON posts.id = saves.post_id`,
    where: sql`saves.user_id = ${viewer}
      AND ${notBlocked(viewer, "posts.authorId")(expressionBuilder<DB>())}`,
    id: "saves.postId",
    at: "saves.createdAt",
  });

/** Who reposted a post, or who liked it. The second is only for its author. */
export async function listPeople(
  db: Database,
  viewer: Viewer,
  { id, what, cursor }: { id: string; what: "likes" | "reposts"; cursor?: string | undefined },
) {
  const { authorId } = await findPost(db, viewer, id);
  if (what === "likes" && authorId !== viewer)
    throw forbidden("Only its author can see who liked a post.");
  const { ids, next } = await pageOfIds(
    db,
    cursor,
    what === "likes"
      ? {
          from: sql`likes`,
          where: sql`post_id = ${id} AND ${isWelcome(viewer, "likes.userId")}`,
          id: "likes.userId",
          at: "likes.createdAt",
        }
      : {
          from: sql`posts`,
          where: sql`repost_of_id = ${id} AND published_at IS NOT NULL AND deleted_at IS NULL
            AND ${isWelcome(viewer, "posts.authorId")}`,
          id: "posts.authorId",
          at: "posts.publishedAt",
        },
  );
  return { items: await loadCards(db, viewer, ids), next };
}
