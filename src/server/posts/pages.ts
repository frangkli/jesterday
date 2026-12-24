import { sql } from "kysely";

import type { FeedPage } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { forbidden } from "../errors.ts";
import { isWanted, isWelcome, loadReader } from "../feeds/rules.ts";
import { pageOfIds, type Source } from "../page.ts";
import { notBlocked, pageOfPeople, type Viewer } from "../people/read.ts";
import { findPost, isGone, loadPosts } from "./read.ts";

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
  const reader = await loadReader(db, viewer);
  return pageOfPosts(db, viewer, cursor, {
    from: sql`posts`,
    where: sql`quote_id = ${id} AND ${isWanted(reader, "posts")}`,
    id: "posts.id",
    at: "posts.publishedAt",
  });
}

/** What someone saved stays here even when they mute its author. */
export const listSaved = (db: Database, viewer: string, cursor: string | undefined) =>
  pageOfPosts(db, viewer, cursor, {
    from: sql`saves JOIN posts ON posts.id = saves.post_id`,
    where: sql`saves.user_id = ${viewer}
      AND ${notBlocked(viewer, "posts.authorId")}`,
    id: "saves.postId",
    at: "saves.createdAt",
  });

/** Who reposted a post, or who liked it. The second is only for its author. */
export async function listReactions(
  db: Database,
  viewer: Viewer,
  { id, what, cursor }: { id: string; what: "likes" | "reposts"; cursor?: string | undefined },
) {
  const { authorId } = await findPost(db, viewer, id);
  if (what === "likes" && authorId !== viewer)
    throw forbidden("Only its author can see who liked a post.");
  return pageOfPeople(
    db,
    viewer,
    cursor,
    what === "likes"
      ? {
          from: sql`likes`,
          where: sql`post_id = ${id} AND ${isWelcome({ viewer }, "likes.userId")}`,
          id: "likes.userId",
          at: "likes.createdAt",
        }
      : {
          from: sql`posts`,
          where: sql`repost_of_id = ${id} AND published_at IS NOT NULL AND deleted_at IS NULL
            AND ${isWelcome({ viewer }, "posts.authorId")}`,
          id: "posts.authorId",
          at: "posts.publishedAt",
        },
  );
}
