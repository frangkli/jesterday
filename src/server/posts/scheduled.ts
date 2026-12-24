import type { ScheduledItem } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { notFound } from "../errors.ts";
import { loadPosts } from "./read.ts";

const selectItems = (db: Database, viewer: string) =>
  db
    .selectFrom("posts")
    .select(["id", "repostOfId", "writtenAt", "dueAt"])
    .where("authorId", "=", viewer)
    .where("kind", "<>", "reply")
    .orderBy("dueAt")
    .orderBy("id");

type Row = Awaited<ReturnType<ReturnType<typeof selectItems>["execute"]>>[number];

async function toItems(db: Database, viewer: string, rows: Row[]): Promise<ScheduledItem[]> {
  const posts = await loadPosts(
    db,
    viewer,
    rows.map((row) => row.repostOfId ?? row.id),
  );
  return rows.map(({ id, repostOfId, writtenAt, dueAt }) => ({
    id,
    what: repostOfId ? "repost" : "post",
    writtenAt: writtenAt.toISOString(),
    dueAt: dueAt.toISOString(),
    post: posts.get(repostOfId ?? id)!,
  }));
}

/** Everything this person has waiting, soonest first. */
export async function loadScheduled(db: Database, viewer: string) {
  const waiting = selectItems(db, viewer)
    .where("publishedAt", "is", null)
    .where("deletedAt", "is", null);
  return toItems(db, viewer, await waiting.execute());
}

export async function loadScheduledItem(db: Database, viewer: string, id: string) {
  const [item] = await toItems(
    db,
    viewer,
    await selectItems(db, viewer).where("id", "=", id).execute(),
  );
  if (!item) throw notFound("This post");
  return item;
}
