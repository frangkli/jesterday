import { sql } from "kysely";

import { spaceOut } from "#/shared/search.ts";
import { parseEntities } from "#/shared/text.ts";

import { announce } from "../bus.ts";
import { type Database, transact } from "../db.ts";
import { refreshLink } from "../media/link.ts";
import { type Notice, notify } from "../notify.ts";
import { addCounts } from "./counts.ts";
import type { StoredPart } from "./parts.ts";

export const BATCH = 100;

/** Posts that could not go out, and when that was. */
const failed = new Map<string, number>();
const TRY_AGAIN = 60_000;

/** Posts that are due, without the ones that just failed: those must not hold up the others. */
export function selectDue(db: Database) {
  for (const [id, at] of failed) if (Date.now() - at > TRY_AGAIN) failed.delete(id);
  return db
    .selectFrom("posts")
    .where("publishedAt", "is", null)
    .where("dueAt", "<=", sql<Date>`now()`)
    .where(sql<boolean>`id <> ALL(${[...failed.keys()]})`)
    .orderBy("dueAt")
    .orderBy("id");
}
type DuePosts = ReturnType<typeof selectDue>;

/**
 * Publishes due posts and returns how many. Safe to run in any number of processes: SKIP LOCKED
 * means two of them never hold the same post, and everything a post sets off commits with it.
 */
export async function publishDue(db: Database, limit = BATCH) {
  const { count, links } = await transact(db, (tx) =>
    publishBatch(tx, selectDue(tx).limit(limit)),
  ).catch((error: unknown) => {
    console.error("[publisher] trying one by one, because together they failed:", error);
    return publishOneByOne(db, limit);
  });
  await transact(db, (tx) => announceEndedPolls(tx, limit));
  // A page may have changed since the post was written.
  for (const link of links) refreshLink(db, link);
  return count;
}

async function publishOneByOne(db: Database, limit: number) {
  const due = await selectDue(db).select("id").limit(limit).execute();
  const links = new Set<string>();
  for (const { id } of due)
    try {
      const batch = await transact(db, (tx) =>
        publishBatch(tx, selectDue(tx).where("id", "=", id)),
      );
      for (const link of batch.links) links.add(link);
    } catch (error) {
      failed.set(id, Date.now());
      console.error(`[publisher] ${id} can’t go out:`, error);
    }
  return { count: due.length, links };
}

async function publishBatch(tx: Database, posts: DuePosts) {
  const due = await posts
    .select(["id", "authorId", "parts", "quoteId", "repostOfId", "deletedAt"])
    .forUpdate()
    .skipLocked()
    .execute();
  if (due.length === 0) return { count: 0, links: new Set<string>() };

  const targets = await lockTargets(
    tx,
    due.flatMap((post) => post.quoteId ?? post.repostOfId ?? []),
  );
  const lost = await dropLostReposts(tx, due, targets);
  // Deleted while waiting: it only gets a time, so that its note shows up today.
  const out = due.filter((post) => !post.deletedAt && !lost.has(post.id));

  await addCounts(
    tx,
    out.flatMap(({ quoteId, repostOfId }) => [
      ...(quoteId ? [{ id: quoteId, quotes: 1 }] : []),
      ...(repostOfId ? [{ id: repostOfId, reposts: 1 }] : []),
    ]),
  );
  await countPosts(
    tx,
    out.filter((post) => !post.repostOfId).map((post) => post.id),
  );
  await notify(tx, await noticesFor(tx, out, targets));
  await markPublished(tx, due, new Set(out.map((post) => post.id)));
  await announce(
    tx,
    ...out.map(({ id, authorId, repostOfId }) => ({
      kind: "published" as const,
      id,
      authorId,
      ...(repostOfId && { repostOf: repostOfId }),
    })),
    ...due
      .filter((post) => !post.deletedAt)
      .map(({ authorId }) => ({ kind: "scheduled" as const, to: authorId })),
  );
  const links = out.flatMap((post) => post.parts.flatMap((part) => part.link ?? []));
  return { count: due.length, links: new Set(links) };
}

interface Due {
  id: string;
  authorId: string;
  parts: StoredPart[];
  quoteId: string | null;
  repostOfId: string | null;
  deletedAt: Date | null;
}
type Targets = Map<string, { authorId: string; deletedAt: Date | null }>;

/** The posts that were quoted or reposted, by id. In one order, so two processes can't block each other. */
async function lockTargets(tx: Database, ids: string[]): Promise<Targets> {
  if (ids.length === 0) return new Map();
  const rows = await tx
    .selectFrom("posts")
    .select(["id", "authorId", "deletedAt"])
    .where("id", "in", ids)
    .orderBy("id", "desc")
    .forNoKeyUpdate()
    .execute();
  return new Map(rows.map((row) => [row.id, row]));
}

/** Removes reposts of what can't be seen any more, without a note: their authors deleted nothing. */
async function dropLostReposts(tx: Database, due: Due[], targets: Targets) {
  const reposts = due.filter((post) => post.repostOfId && !post.deletedAt);
  if (reposts.length === 0) return new Set<string>();
  const { rows: blocked } = await sql<{ id: string }>`
    SELECT repost.id FROM posts repost
    JOIN posts original ON original.id = repost.repost_of_id
    JOIN blocks ON (blocker_id, blocked_id) = (repost.author_id, original.author_id)
      OR (blocked_id, blocker_id) = (repost.author_id, original.author_id)
    WHERE repost.id = ANY(${reposts.map((post) => post.id)})
  `.execute(tx);
  const lost = new Set([
    ...blocked.map((repost) => repost.id),
    ...reposts.flatMap(({ id, repostOfId }) => (targets.get(repostOfId!)?.deletedAt ? id : [])),
  ]);
  if (lost.size > 0)
    await tx
      .deleteFrom("posts")
      .where("id", "in", [...lost])
      .execute();
  return lost;
}

async function countPosts(tx: Database, ids: string[]) {
  await sql`
    WITH written AS (
      SELECT author_id, count(*)::int AS posts FROM posts WHERE id = ANY(${ids}) GROUP BY author_id
    ), author AS (
      SELECT users.id, written.posts FROM users JOIN written ON written.author_id = users.id
      ORDER BY users.id FOR NO KEY UPDATE OF users
    )
    UPDATE users SET posts = users.posts + author.posts FROM author WHERE users.id = author.id
  `.execute(tx);
}

async function noticesFor(tx: Database, out: Due[], targets: Targets) {
  if (out.length === 0) return [];
  const people = await tx
    .selectFrom("postPeople")
    .select(["postId", "userId", "how"])
    .where(
      "postId",
      "in",
      out.map((post) => post.id),
    )
    // Mentions before tags: `notify` keeps the first reason.
    .orderBy("how")
    .execute();
  const byPost = Map.groupBy(people, (person) => person.postId);
  const listeners = await tx
    .selectFrom("follows")
    .select(["followerId", "followedId"])
    .where("notified", "=", true)
    .where(
      "followedId",
      "in",
      out.map((post) => post.authorId),
    )
    .execute();
  const byAuthor = Map.groupBy(listeners, (follow) => follow.followedId);

  return out.flatMap(({ id, authorId, quoteId, repostOfId }): Notice[] => {
    if (repostOfId)
      return [
        {
          to: targets.get(repostOfId)!.authorId,
          kind: "repost",
          actorId: authorId,
          postId: repostOfId,
        },
        { to: authorId, kind: "published", actorId: authorId, postId: repostOfId },
      ];
    const quoted = targets.get(quoteId ?? "");
    return [
      { to: authorId, kind: "published", actorId: null, postId: id },
      ...(quoted && !quoted.deletedAt
        ? [{ to: quoted.authorId, kind: "quote" as const, actorId: authorId, postId: id }]
        : []),
      ...(byPost.get(id) ?? []).map(({ userId, how }): Notice => ({
        to: userId,
        kind: how === "tag" ? "tag" : "mention",
        actorId: authorId,
        postId: id,
      })),
      ...(byAuthor.get(authorId) ?? []).map(({ followerId }): Notice => ({
        to: followerId,
        kind: "post",
        actorId: authorId,
        postId: id,
      })),
    ];
  });
}

/**
 * How many letters search looks at. Only a thread full of very long links has more. Postgres fails
 * on far more than this, and then the post could never go out.
 */
const MAX_SEARCHED = 50_000;

/**
 * Sets the moment, starts the poll, and lets search and hashtags find the post. Comes last and
 * takes the time of now, not of the start: a feed that is read meanwhile must not think it has
 * everything up to a moment that this post is still going to have. For the same reason the lock lets
 * only one process at a time do this, until it commits.
 */
async function markPublished(tx: Database, due: Due[], out: Set<string>) {
  const rows = due.map(({ id, authorId, parts }) => {
    const text = out.has(id) ? parts.map((part) => part.text).join("\n") : null;
    const tags = new Map<string, string>();
    for (const { type, value } of parseEntities(text ?? ""))
      if (type === "hashtag" && !tags.has(value.toLowerCase()))
        tags.set(value.toLowerCase(), value);
    return {
      id,
      authorId,
      text: text && spaceOut(text),
      minutes: text === null ? null : (parts.find((part) => part.poll)?.poll?.minutes ?? null),
      tags: Array.from(tags, ([tag, shownAs]) => ({ tag, shownAs })),
    };
  });
  await sql`
    WITH due AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        AS due(id text, "authorId" text, text text, minutes int, tags jsonb)
    ), moment AS MATERIALIZED (
      SELECT clock_timestamp() AS at FROM pg_advisory_xact_lock(1)
    ), published AS (
      UPDATE posts SET
        published_at = moment.at,
        poll_closes_at = moment.at + make_interval(mins => due.minutes),
        search = to_tsvector('plain', nullif(left(due.text, ${MAX_SEARCHED}), ''))
      FROM due, moment WHERE posts.id = due.id
    )
    INSERT INTO hashtags (tag, post_id, author_id, shown_as, published_at)
    SELECT tag.tag, due.id, due."authorId", tag."shownAs", moment.at
    FROM due, moment, jsonb_to_recordset(due.tags) AS tag(tag text, "shownAs" text)
  `.execute(tx);
}

async function announceEndedPolls(tx: Database, limit: number) {
  const ended = await tx
    .selectFrom("posts")
    .select(["id", "authorId"])
    .where("pollClosesAt", "<=", sql<Date>`now()`)
    .where("pollAnnounced", "=", false)
    .limit(limit)
    .forNoKeyUpdate()
    .skipLocked()
    .execute();
  if (ended.length === 0) return;
  const ids = ended.map((poll) => poll.id);
  await tx.updateTable("posts").set({ pollAnnounced: true }).where("id", "in", ids).execute();
  const votes = await tx
    .selectFrom("pollVotes")
    .select(["postId", "userId"])
    .where("postId", "in", ids)
    .execute();
  const authors = new Map(ended.map(({ id, authorId }) => [id, authorId]));
  await notify(tx, [
    ...ended.map(({ id, authorId }): Notice => ({
      to: authorId,
      kind: "poll",
      actorId: null,
      postId: id,
    })),
    ...votes.map(({ postId, userId }): Notice => ({
      to: userId,
      kind: "poll",
      actorId: authors.get(postId)!,
      postId,
    })),
  ]);
}
