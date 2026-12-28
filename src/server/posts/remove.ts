import { sql } from "kysely";

import { announce } from "../bus.ts";
import { type Database, transact } from "../db.ts";
import { notFound } from "../errors.ts";
import { removeFiles } from "../media/storage.ts";
import { addCounts } from "./counts.ts";
import { isLost } from "./lost.ts";

/**
 * Deletes a post, a reply or a repost of the viewer. What was in it is gone at once, and the row
 * stays for the note in the feed on the day it was due.
 */
export async function removePost(db: Database, viewer: string, id: string) {
  const files = await transact(db, async (tx) => {
    // The publisher holds reposts before it counts them on the original. Take them in that order.
    const reposts = await tx
      .selectFrom("posts")
      .select(["authorId", "publishedAt", "deletedAt"])
      .where("repostOfId", "=", id)
      .orderBy("id", "desc")
      .forUpdate()
      .execute();
    const post = await tx
      .selectFrom("posts")
      .select(["kind", "parentId", "quoteId", "repostOfId", "publishedAt", "deletedAt"])
      .where("id", "=", id)
      .where("authorId", "=", viewer)
      .forNoKeyUpdate()
      .executeTakeFirst();
    if (!post) throw notFound("This post");
    if (post.deletedAt) return [];
    if (post.repostOfId) {
      await takeBack(tx, viewer, post.repostOfId);
      return [];
    }

    const uploads = await wipe(tx, id);
    if (post.publishedAt === null) {
      await announce(tx, { kind: "scheduled", to: viewer });
      return uploads;
    }

    // The ones that are still waiting stay until their day, so whoever planned them can see why they
    // don't go out.
    await tx
      .deleteFrom("posts")
      .where("repostOfId", "=", id)
      .where("publishedAt", "is not", null)
      .where("deletedAt", "is", null)
      .execute();
    await addCounts(tx, [
      ...(post.parentId ? [{ id: post.parentId, replies: -1 }] : []),
      ...(post.quoteId ? [{ id: post.quoteId, quotes: -1 }] : []),
    ]);
    await tx
      .updateTable("users")
      .set((eb) => ({
        posts: eb("posts", "-", post.kind === "post" ? 1 : 0),
        pinnedPostId: eb.fn("nullif", ["pinnedPostId", eb.val(id)]),
      }))
      .where("id", "=", viewer)
      .execute();
    await announce(
      tx,
      { kind: "deleted", id, authorId: viewer },
      ...reposts
        .filter((repost) => repost.publishedAt === null && repost.deletedAt === null)
        .map(({ authorId }) => ({ kind: "scheduled" as const, to: authorId })),
    );
    return uploads;
  });
  await removeUploads(db, files);
}

/** Not the start of the transaction: it may have waited for the publisher, and feeds compare the two. */
const now = sql<Date>`clock_timestamp()`;

/** Empties a post and forgets everyone who had to do with it. Returns its uploads, now unused. */
async function wipe(tx: Database, id: string) {
  await tx
    .updateTable("posts")
    .set({
      deletedAt: now,
      parts: "[]",
      quoteId: null,
      sensitive: false,
      search: null,
      hasMedia: false,
      pollClosesAt: null,
      reposts: 0,
      likes: 0,
      saves: 0,
      views: 0,
    })
    .where("id", "=", id)
    .execute();
  for (const table of [
    // First, because it waits until those who are being told of it right now have their notification.
    "leftToTell",
    "postPeople",
    "likes",
    "saves",
    "pollVotes",
    "hashtags",
    "notifications",
  ] as const)
    await tx.deleteFrom(table).where("postId", "=", id).execute();
  return tx
    .updateTable("media")
    .set({ postId: null })
    .where("postId", "=", id)
    .returning(["id", "key", "smallKey"])
    .execute();
}

type Upload = Awaited<ReturnType<typeof wipe>>[number];

/** If this fails, the uploads are left without a post, and the clean-up of unused ones tries again. */
async function removeUploads(db: Database, uploads: Upload[]) {
  if (uploads.length === 0) return;
  try {
    await removeFiles(uploads.flatMap(({ key, smallKey }) => (smallKey ? [key, smallKey] : [key])));
    await db
      .deleteFrom("media")
      .where(
        "id",
        "in",
        uploads.map(({ id }) => id),
      )
      .execute();
  } catch (error) {
    console.error("[media] files of a deleted post could not be removed:", error);
  }
}

/** Takes back the viewer's repost of a post, waiting or live. Without one there is nothing to do. */
export const removeRepost = (db: Database, viewer: string, postId: string) =>
  transact(db, (tx) => takeBack(tx, viewer, postId));

async function takeBack(tx: Database, viewer: string, postId: string) {
  const lost = await tx
    .deleteFrom("posts")
    .where("authorId", "=", viewer)
    .where("repostOfId", "=", postId)
    .where("publishedAt", "is", null)
    .where("deletedAt", "is", null)
    .where(isLost)
    .returning("id")
    .executeTakeFirst();
  if (lost) return announce(tx, { kind: "scheduled", to: viewer });
  const repost = await tx
    .updateTable("posts")
    .set({ deletedAt: now })
    .where("authorId", "=", viewer)
    .where("repostOfId", "=", postId)
    .where("deletedAt", "is", null)
    .returning(["id", "dueAt", "publishedAt"])
    .executeTakeFirst();
  if (!repost) return;
  if (repost.publishedAt === null)
    return announce(
      tx,
      { kind: "scheduled", to: viewer },
      { kind: "mine", to: viewer, id: postId, mine: { repost: null } },
    );
  await addCounts(tx, [{ id: postId, reposts: -1 }]);
  // The other person was told once and is not told again. The writer is, when a new repost goes out.
  await tx
    .deleteFrom("notifications")
    .where("userId", "=", viewer)
    .where("kind", "=", "published")
    .where("actorId", "=", viewer)
    .where("postId", "=", postId)
    .execute();
  await announce(tx, {
    kind: "deleted",
    id: repost.id,
    authorId: viewer,
    repostOf: postId,
    dueAt: repost.dueAt.toISOString(),
  });
}
