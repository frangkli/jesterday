import { ORPCError } from "@orpc/server";
import { sql } from "kysely";

import type { Counts, Poll, Post, ReplyPolicy } from "#/shared/contract.ts";

import { announce } from "../bus.ts";
import { type Database, transact } from "../db.ts";
import { forbidden, invalid, notFound } from "../errors.ts";
import { notify } from "../notify.ts";
import { checkPace, DAY } from "../pace.ts";
import { addCounts } from "./counts.ts";
import { countsOf, findPost, findPostOrNote, lockPost, requirePost } from "./read.ts";

// Everything here sets a state, so doing it twice changes nothing. Counters move with the row.

export async function setLike(
  db: Database,
  viewer: string,
  id: string,
  on: boolean,
): Promise<Counts> {
  return transact(db, async (tx) => {
    const post = await lockPost(tx, viewer, id);
    if (on)
      await checkPace(
        tx,
        viewer,
        "likes",
        // Whom they told, because taking a like back leaves no trace.
        sql`SELECT created_at AS at FROM notifications WHERE actor_id = ${viewer} AND kind = 'like'`,
        { most: 1000, ...DAY },
      );
    if (!(await setRow(tx, "likes", viewer, id, on))) return countsOf(post);
    const [counts] = await addCounts(tx, [{ id, likes: on ? 1 : -1 }]);
    if (on) await notify(tx, [{ to: post.authorId, kind: "like", actorId: viewer, postId: id }]);
    await announce(tx, { kind: "mine", to: viewer, id, mine: { liked: on } });
    return countsOf(counts!);
  });
}

export async function setSaved(
  db: Database,
  viewer: string,
  id: string,
  on: boolean,
): Promise<Counts> {
  return transact(db, async (tx) => {
    const post = await lockPost(tx, viewer, id);
    if (!(await setRow(tx, "saves", viewer, id, on))) return countsOf(post);
    const saves = post.saves + (on ? 1 : -1);
    await tx.updateTable("posts").set({ saves }).where("id", "=", id).execute();
    await announce(tx, { kind: "mine", to: viewer, id, mine: { saved: on } });
    return countsOf({ ...post, saves });
  });
}

/** Returns whether anything changed. */
async function setRow(
  tx: Database,
  table: "likes" | "saves" | "hiddenPosts",
  userId: string,
  postId: string,
  on: boolean,
) {
  if (on) {
    const { numInsertedOrUpdatedRows } = await tx
      .insertInto(table)
      .values({ userId, postId })
      .onConflict((conflict) => conflict.doNothing())
      .executeTakeFirstOrThrow();
    return numInsertedOrUpdatedRows === 1n;
  }
  const { numDeletedRows } = await tx
    .deleteFrom(table)
    .where("userId", "=", userId)
    .where("postId", "=", postId)
    .executeTakeFirstOrThrow();
  return numDeletedRows === 1n;
}

/** The first vote counts. Voting again returns the poll as it is. */
export async function vote(
  db: Database,
  viewer: string,
  id: string,
  choice: number,
): Promise<Poll> {
  const post = await requirePost(db, viewer, id);
  const poll = pollOf(post);
  if (!post.publishedAt || !poll?.options[choice]) throw invalid("This post has no such choice.");
  if (post.author.id === viewer) throw forbidden("You can’t vote in your own poll.");
  if (poll.choice !== null) return poll;
  if (poll.closed) throw new ORPCError("CLOSED", { status: 409, message: "This poll has ended." });
  await transact(db, async (tx) => {
    await lockPost(tx, viewer, id);
    await tx
      .insertInto("pollVotes")
      .values({ postId: id, userId: viewer, choice })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  });
  return pollOf(await requirePost(db, viewer, id))!;
}

const pollOf = (post: Post) => post.parts.find((part) => part.poll)?.poll;

export async function setPinned(db: Database, viewer: string, id: string, on: boolean) {
  await transact(db, async (tx) => {
    if (!on) {
      await tx
        .updateTable("users")
        .set({ pinnedPostId: null })
        .where("id", "=", viewer)
        .where("pinnedPostId", "=", id)
        .execute();
      return;
    }
    const { authorId } = await lockPost(tx, viewer, id);
    if (authorId !== viewer) throw forbidden("You can only pin your own posts.");
    await tx.updateTable("users").set({ pinnedPostId: id }).where("id", "=", viewer).execute();
  });
}

/** Who may reply is up to the post that started the conversation, so replies have no such setting. */
export async function setReplyPolicy(
  db: Database,
  viewer: string,
  id: string,
  replyPolicy: ReplyPolicy,
) {
  const { numUpdatedRows } = await db
    .updateTable("posts")
    .set({ replyPolicy })
    .where("id", "=", id)
    .where("authorId", "=", viewer)
    .where("kind", "=", "post")
    .where("deletedAt", "is", null)
    .executeTakeFirstOrThrow();
  if (numUpdatedRows === 0n) throw notFound("This post");
}

export async function setHidden(db: Database, viewer: string, id: string, on: boolean) {
  await findPost(db, viewer, id);
  await setRow(db, "hiddenPosts", viewer, id, on);
}

/** Whoever started a conversation decides which replies by others stand in it. */
export async function setReplyHidden(db: Database, viewer: string, id: string, on: boolean) {
  const { authorId, rootId } = await findPost(db, viewer, id);
  const root = rootId ? await findPostOrNote(db, viewer, rootId) : null;
  if (root?.authorId !== viewer || authorId === viewer)
    throw forbidden("Only whoever started a conversation can hide replies by others in it.");
  await db.updateTable("posts").set({ hiddenReply: on }).where("id", "=", id).execute();
}

/** Turns off notifications for the whole conversation, from any post in it. */
export async function setConversationMuted(db: Database, viewer: string, id: string, on: boolean) {
  const post = await findPost(db, viewer, id);
  const rootId = post.rootId ?? post.id;
  await (on
    ? db
        .insertInto("mutedConversations")
        .values({ userId: viewer, rootId })
        .onConflict((conflict) => conflict.doNothing())
        .execute()
    : db
        .deleteFrom("mutedConversations")
        .where("userId", "=", viewer)
        .where("rootId", "=", rootId)
        .execute());
}

/** Takes the viewer out of the people tagged in a post. Being mentioned in its text stays. */
export async function untag(db: Database, viewer: string, id: string) {
  await findPost(db, viewer, id);
  await transact(db, async (tx) => {
    await tx
      .deleteFrom("postPeople")
      .where("postId", "=", id)
      .where("userId", "=", viewer)
      .where("how", "=", "tag")
      .execute();
    await tx
      .deleteFrom("notifications")
      .where("postId", "=", id)
      .where("userId", "=", viewer)
      .where("kind", "=", "tag")
      .execute();
  });
}

/**
 * Who saw which post today. Only in memory, because we tell people that we don't keep it. After a
 * restart, or by way of another process, someone can count once more.
 */
const views = { day: 0, seen: new Set<string>() };
/** About 20 MB. When there are more, it starts over. */
const MOST_VIEWS = 200_000;

/** Counts a person once per post and day, and never for their own. */
export async function countViews(db: Database, viewer: string, ids: string[]) {
  const day = Math.floor(Date.now() / 86_400_000);
  if (day !== views.day || views.seen.size > MOST_VIEWS) views.seen.clear();
  views.day = day;
  const fresh = ids.filter((id) => !views.seen.has(viewer + id));
  if (fresh.length === 0) return;
  for (const id of fresh) views.seen.add(viewer + id);
  // Locked in one order first, so two pages that show the same posts can't block each other.
  await transact(db, (tx) =>
    sql`
    WITH seen AS (
      SELECT id FROM posts
      WHERE id = ANY(${fresh}) AND author_id <> ${viewer} AND kind <> 'repost'
        AND published_at IS NOT NULL AND deleted_at IS NULL
      ORDER BY id DESC FOR NO KEY UPDATE
    )
    UPDATE posts SET views = views + 1 FROM seen WHERE posts.id = seen.id`.execute(tx),
  );
}
