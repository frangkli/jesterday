import type { ScheduledItem } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { notFound } from "../errors.ts";
import { loadPeople } from "../people/read.ts";
import { loadPosts } from "./read.ts";

const selectItems = (db: Database, viewer: string) =>
  db
    .selectFrom("posts")
    .leftJoin("posts as original", "original.id", "posts.repostOfId")
    .select(["posts.id", "posts.repostOfId", "posts.writtenAt", "posts.dueAt"])
    .select("original.authorId as originalAuthorId")
    .where("posts.authorId", "=", viewer)
    .where("posts.kind", "<>", "reply")
    .orderBy("posts.dueAt")
    .orderBy("posts.id");

type Row = Awaited<ReturnType<ReturnType<typeof selectItems>["execute"]>>[number];

async function toItems(db: Database, viewer: string, rows: Row[]): Promise<ScheduledItem[]> {
  const posts = await loadPosts(
    db,
    viewer,
    rows.map((row) => row.repostOfId ?? row.id),
  );
  const people = await loadPeople(
    db,
    rows.flatMap((row) => row.originalAuthorId ?? []),
  );
  return rows.map(({ id, repostOfId, originalAuthorId, writtenAt, dueAt }) => ({
    id,
    what: repostOfId ? "repost" : "post",
    writtenAt: writtenAt.toISOString(),
    dueAt: dueAt.toISOString(),
    post: posts.get(repostOfId ?? id)!,
    originalAuthor: people.get(originalAuthorId ?? ""),
  }));
}

/** Everything this person has waiting, soonest first. Also reposts that will not go out any more. */
export async function listScheduled(db: Database, viewer: string) {
  const waiting = selectItems(db, viewer)
    .where("posts.publishedAt", "is", null)
    .where("posts.deletedAt", "is", null);
  return toItems(db, viewer, await waiting.execute());
}

export async function loadScheduledItem(db: Database, viewer: string, id: string) {
  const [item] = await toItems(
    db,
    viewer,
    await selectItems(db, viewer).where("posts.id", "=", id).execute(),
  );
  if (!item) throw notFound("This post");
  return item;
}
