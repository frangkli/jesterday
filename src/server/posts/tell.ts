import { sql } from "kysely";

import { type Database, transact } from "../db.ts";
import { type Notice, notify } from "../notify.ts";
import { notSetAside, setAside } from "./publish.ts";

/** People told at a time: so few that a post which falls due meanwhile hardly has to wait. */
export const SLICE = 1000;

/**
 * Tells the next people of a post that went out or a poll that ended, and returns whether there may
 * be more to do. What a slice did and how far it got are saved together, so any number of processes
 * can take turns, and none of them has to finish.
 */
export async function tellSome(db: Database) {
  await transact(db, endPolls);
  let postId = "";
  try {
    return await transact(db, async (tx) => {
      // First what nobody has heard of yet, so that a few people don't wait behind very many. Posts
      // are locked before people, and whoever has this one is deleting its author.
      const { rows } = await sql<Left>`
        SELECT post_id, left_to_tell.kind, told_to, named, author_id
        FROM left_to_tell JOIN posts ON posts.id = post_id
        WHERE ${notSetAside("postId")}
        ORDER BY told_to LIMIT 1
        FOR UPDATE OF left_to_tell SKIP LOCKED
        FOR KEY SHARE OF posts SKIP LOCKED`.execute(tx);
      const [left] = rows;
      if (!left) return false;
      ({ postId } = left);
      await tellSlice(tx, left);
      return true;
    });
  } catch (error) {
    if (!postId) throw error;
    setAside(postId, "not everyone could be told of it", error);
    return true;
  }
}

interface Left {
  postId: string;
  kind: string;
  toldTo: string;
  named: string[];
  authorId: string;
}

async function tellSlice(tx: Database, { postId, kind, toldTo, named, authorId }: Left) {
  const isPoll = kind === "poll";
  const people = isPoll
    ? sql`SELECT user_id AS id FROM poll_votes WHERE post_id = ${postId}`
    : sql`SELECT follower_id AS id FROM follows WHERE followed_id = ${authorId} AND notified`;
  const { rows } = await sql<{ id: string }>`
    SELECT id FROM (${people}) person WHERE id > ${toldTo} AND id <> ALL(${named})
    ORDER BY id LIMIT ${SLICE}`.execute(tx);
  await notify(
    tx,
    rows.map(({ id }): Notice => ({
      to: id,
      kind: isPoll ? "poll" : "post",
      actorId: authorId,
      postId,
    })),
  );
  const last = rows[SLICE - 1];
  await sql`${
    last ? sql`UPDATE left_to_tell SET told_to = ${last.id}` : sql`DELETE FROM left_to_tell`
  } WHERE post_id = ${postId} AND kind = ${kind}`.execute(tx);
}

const BATCH = 100;

/** Marks polls that ended and tells their authors. The voters come after. */
async function endPolls(tx: Database) {
  const ended = await tx
    .selectFrom("posts")
    .select(["id", "authorId"])
    .where("pollClosesAt", "<=", sql<Date>`now()`)
    .where("pollAnnounced", "=", false)
    .limit(BATCH)
    .forNoKeyUpdate()
    .skipLocked()
    .execute();
  if (ended.length === 0) return;
  const ids = ended.map((poll) => poll.id);
  await tx.updateTable("posts").set({ pollAnnounced: true }).where("id", "in", ids).execute();
  await notify(
    tx,
    ended.map(({ id, authorId }): Notice => ({
      to: authorId,
      kind: "poll",
      actorId: null,
      postId: id,
    })),
  );
  await tx
    .insertInto("leftToTell")
    .values(ids.map((postId) => ({ postId, kind: "poll" })))
    .execute();
}
