import { sql } from "kysely";

import type { Relation } from "#/shared/contract.ts";

import { type Database, transact } from "../db.ts";
import { forbidden, invalid, notFound } from "../errors.ts";
import { notify } from "../notify.ts";
import { checkPace, DAY } from "../pace.ts";
import { loadCards } from "./read.ts";

// Everything here sets a state, so doing it twice changes nothing. Counters move with the row.

export function setFollow(db: Database, viewer: string, id: string, on: boolean) {
  return change(db, viewer, id, async (tx) => {
    if (!on) return unfollow(tx, viewer, id);
    const { blocking, blockedBy } = await relationTo(tx, viewer, id);
    if (blocking) throw forbidden("Unblock this person to follow them.");
    if (blockedBy) throw forbidden("You can’t follow this person.");
    await checkPace(
      tx,
      viewer,
      "follows",
      // Whom they told, because unfollowing leaves no trace.
      sql`SELECT created_at AS at FROM notifications WHERE actor_id = ${viewer} AND kind = 'follow'`,
      { most: 400, ...DAY },
    );
    const { numInsertedOrUpdatedRows } = await tx
      .insertInto("follows")
      .values({ followerId: viewer, followedId: id })
      .onConflict((conflict) => conflict.doNothing())
      .executeTakeFirstOrThrow();
    if (numInsertedOrUpdatedRows === 0n) return;
    await countFollow(tx, viewer, id, 1);
    await notify(tx, [{ to: id, kind: "follow", actorId: viewer, postId: null }]);
  });
}

/** Being told when someone posts is part of following them, and ends with it. */
export function setNotified(db: Database, viewer: string, id: string, on: boolean) {
  return change(db, viewer, id, async (tx) => {
    const { numUpdatedRows } = await tx
      .updateTable("follows")
      .set({ notified: on })
      .where("followerId", "=", viewer)
      .where("followedId", "=", id)
      .executeTakeFirstOrThrow();
    if (numUpdatedRows === 0n && on) throw invalid("Follow this person first.");
  });
}

/** They stop following each other, and stay apart when the block ends. */
export function setBlock(db: Database, viewer: string, id: string, on: boolean) {
  return change(db, viewer, id, async (tx) => {
    if (on) {
      await tx
        .insertInto("blocks")
        .values({ blockerId: viewer, blockedId: id })
        .onConflict((conflict) => conflict.doNothing())
        .execute();
      await unfollow(tx, viewer, id);
      await unfollow(tx, id, viewer);
    } else
      await tx
        .deleteFrom("blocks")
        .where("blockerId", "=", viewer)
        .where("blockedId", "=", id)
        .execute();
  });
}

export function setMute(db: Database, viewer: string, id: string, on: boolean) {
  return change(db, viewer, id, async (tx) => {
    if (on)
      await tx
        .insertInto("mutes")
        .values({ muterId: viewer, mutedId: id })
        .onConflict((conflict) => conflict.doNothing())
        .execute();
    else
      await tx
        .deleteFrom("mutes")
        .where("muterId", "=", viewer)
        .where("mutedId", "=", id)
        .execute();
  });
}

/**
 * Holds both people, always in the same order, until the change is saved. So nobody can follow
 * someone who is blocking them at that moment, and two changes never wait for each other.
 */
function change(
  db: Database,
  viewer: string,
  id: string,
  act: (tx: Database) => Promise<void>,
): Promise<Relation> {
  if (id === viewer) throw invalid("You can’t do that to yourself.");
  return transact(db, async (tx) => {
    const found = await tx
      .selectFrom("users")
      .select("id")
      .where("id", "in", [viewer, id])
      .orderBy("id")
      .forNoKeyUpdate()
      .execute();
    if (found.length < 2) throw notFound("This person");
    await act(tx);
    return relationTo(tx, viewer, id);
  });
}

const relationTo = async (tx: Database, viewer: string, id: string) =>
  (await loadCards(tx, viewer, [id]))[0]!.relation!;

async function unfollow(tx: Database, followerId: string, followedId: string) {
  const { numDeletedRows } = await tx
    .deleteFrom("follows")
    .where("followerId", "=", followerId)
    .where("followedId", "=", followedId)
    .executeTakeFirstOrThrow();
  if (numDeletedRows > 0n) await countFollow(tx, followerId, followedId, -1);
}

async function countFollow(tx: Database, followerId: string, followedId: string, by: 1 | -1) {
  await tx
    .updateTable("users")
    .set((eb) => ({ following: eb("following", "+", by) }))
    .where("id", "=", followerId)
    .execute();
  await tx
    .updateTable("users")
    .set((eb) => ({ followers: eb("followers", "+", by) }))
    .where("id", "=", followedId)
    .execute();
}
