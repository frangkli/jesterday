import { ORPCError } from "@orpc/server";
import { type InsertObject, sql } from "kysely";

import type { NewPart, Post, ReplyPolicy, ScheduledItem } from "#/shared/contract.ts";
import { LIMITS } from "#/shared/limits.ts";
import { DUE_MESSAGES, dueProblem } from "#/shared/schedule.ts";
import { isBlank, isValidText, MAX_WEIGHT, parseEntities } from "#/shared/text.ts";

import { announce } from "../bus.ts";
import { type Database, transact } from "../db.ts";
import { forbidden, invalid } from "../errors.ts";
import { searchable } from "../feeds/search.ts";
import { typeOf } from "../media/file.ts";
import { storage } from "../media/storage.ts";
import { type Notice, notify } from "../notify.ts";
import { checkPace, DAY } from "../pace.ts";
import { notBlocked } from "../people/read.ts";
import type { DB } from "../schema.gen.ts";
import { oneLine } from "../text.ts";
import { addCounts } from "./counts.ts";
import { type StoredPart, toJson } from "./parts.ts";
import { findPost, lockPost, requirePost } from "./read.ts";
import { loadScheduledItem } from "./scheduled.ts";

interface NewPost {
  id: string;
  parts: NewPart[];
  dueAt: string;
  quoteId?: string | null | undefined;
  replyPolicy: ReplyPolicy;
  sensitive: boolean;
  tagged: string[];
  draftId?: string | null | undefined;
}

/** Saves a post, a quote or a thread, to go out when it is due. */
export async function schedulePost(
  db: Database,
  viewer: string,
  { id, parts, dueAt, quoteId, replyPolicy, sensitive, tagged, draftId }: NewPost,
): Promise<ScheduledItem> {
  await checkFiles(db, viewer, parts);
  await transact(db, async (tx) => {
    await lockWriter(tx, viewer);
    if (await isSaved(tx, viewer, id, "post")) return;
    const due = await checkWait(tx, viewer, dueAt);
    if (quoteId) await findRepeatable(tx, viewer, quoteId);
    await insertWritten(tx, parts, {
      id,
      authorId: viewer,
      kind: "post",
      quoteId: quoteId ?? null,
      replyPolicy,
      sensitive,
      dueAt: due,
    });
    if (tagged.length > 0) {
      await tx
        .insertInto("postPeople")
        .columns(["postId", "userId", "how"])
        .expression(
          tx
            .selectFrom("users")
            .select((eb) => [
              eb.val(id).as("postId"),
              "users.id as userId",
              eb.val("tag").as("how"),
            ])
            .where("users.id", "in", tagged)
            .where("users.id", "<>", viewer)
            .where(notBlocked(viewer, "users.id")),
        )
        .execute();
    }
    if (draftId) {
      await tx
        .deleteFrom("drafts")
        .where("id", "=", draftId)
        .where("userId", "=", viewer)
        .execute();
    }
    await announce(tx, { kind: "scheduled", to: viewer });
  });
  return loadScheduledItem(db, viewer, id);
}

/** A second repost of the same post returns the first. */
export async function scheduleRepost(
  db: Database,
  viewer: string,
  { id, postId, dueAt }: { id: string; postId: string; dueAt: string },
): Promise<ScheduledItem> {
  const saved = await transact(db, async (tx) => {
    // Until this is saved the original can't be deleted, or it would leave the repost behind.
    await tx.selectFrom("posts").select("id").where("id", "=", postId).forNoKeyUpdate().execute();
    await lockWriter(tx, viewer);
    if (await isSaved(tx, viewer, id, "repost")) return id;
    await findRepeatable(tx, viewer, postId);
    const earlier = await tx
      .selectFrom("posts")
      .select("id")
      .where("authorId", "=", viewer)
      .where("repostOfId", "=", postId)
      .where("deletedAt", "is", null)
      .executeTakeFirst();
    if (earlier) return earlier.id;
    const due = await checkWait(tx, viewer, dueAt);
    await tx
      .insertInto("posts")
      .values({ id, authorId: viewer, kind: "repost", repostOfId: postId, dueAt: due })
      .execute();
    const repost = { id, dueAt: due.toISOString(), live: false };
    await announce(
      tx,
      { kind: "scheduled", to: viewer },
      { kind: "mine", to: viewer, id: postId, mine: { repost } },
    );
    return id;
  });
  return loadScheduledItem(db, viewer, saved);
}

/** Nobody talks to more people than this in one reply, but someone could name them. */
const MOST_TOLD = 10;

/** Replies are out at once. They never get a row of their own in a home feed. */
export async function replyTo(
  db: Database,
  viewer: string,
  { id, postId, sensitive, ...part }: { id: string; postId: string; sensitive: boolean } & NewPart,
): Promise<Post> {
  const { canReply } = await requirePost(db, viewer, postId);
  if (!canReply) throw forbidden("You can’t reply to this post.");
  await checkPace(
    db,
    "replies",
    sql`SELECT published_at AS at FROM posts WHERE author_id = ${viewer} AND kind = 'reply'`,
    { most: 30, minutes: 5, again: "in a few minutes" },
    { most: 300, ...DAY },
  );
  await checkFiles(db, viewer, [part]);
  await transact(db, async (tx) => {
    const parent = await lockPost(tx, viewer, postId);
    if (await isSaved(tx, viewer, id, "reply")) return;
    const rootId = parent.rootId ?? parent.id;
    const now = sql<Date>`now()`;
    const mentioned = await insertWritten(tx, [part], {
      id,
      authorId: viewer,
      kind: "reply",
      parentId: postId,
      rootId,
      sensitive,
      dueAt: now,
      publishedAt: now,
    });
    await addCounts(tx, [{ id: postId, replies: 1 }]);
    await notify(tx, [
      { to: parent.authorId, kind: "reply", actorId: viewer, postId: id },
      ...mentioned
        // Neither of them is told about being named, so they take nobody's place.
        .filter((to) => to !== viewer && to !== parent.authorId)
        .slice(0, MOST_TOLD)
        .map((to): Notice => ({ to, kind: "mention", actorId: viewer, postId: id })),
    ]);
    await announce(tx, { kind: "reply", id, parentId: postId, rootId });
  });
  return requirePost(db, viewer, id);
}

/** One at a time per person, so that two tabs can't go over the limit or save the same post twice. */
export const lockWriter = (tx: Database, viewer: string) =>
  tx.selectFrom("users").select("id").where("id", "=", viewer).forNoKeyUpdate().execute();

/**
 * Whether this very request was saved before, because the answer to it got lost. An id that someone
 * else uses is an error that says nothing about their post.
 */
async function isSaved(
  tx: Database,
  viewer: string,
  id: string,
  kind: "post" | "repost" | "reply",
) {
  const found = await tx
    .selectFrom("posts")
    .select(["authorId", "kind"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (!found) return false;
  if (found.authorId !== viewer || found.kind !== kind)
    throw invalid("This couldn’t be saved. Try again.");
  return true;
}

/** Returns the moment, which Postgres would not read in every time zone that a client may name. */
async function checkWait(tx: Database, viewer: string, dueAt: string) {
  const due = new Date(dueAt);
  const problem = dueProblem(due, new Date(), "server");
  if (problem) throw new ORPCError(problem, { status: 422, message: DUE_MESSAGES[problem] });
  const { count } = await tx
    .selectFrom("posts")
    .select(sql<number>`count(*)::int`.as("count"))
    .where("authorId", "=", viewer)
    .where("publishedAt", "is", null)
    .where("deletedAt", "is", null)
    .executeTakeFirstOrThrow();
  if (count >= LIMITS.scheduledPerPerson)
    throw new ORPCError("TOO_MANY", {
      status: 422,
      message: `You can have ${LIMITS.scheduledPerPerson} posts waiting. Delete one, or wait until one goes out.`,
    });
  return due;
}

/** Only what is out can be quoted or reposted. It may still be deleted before the quote is due. */
async function findRepeatable(tx: Database, viewer: string, id: string) {
  const { publishedAt } = await findPost(tx, viewer, id);
  if (!publishedAt) throw invalid("That post hasn’t gone out yet.");
}

const mediaIdsOf = (parts: NewPart[]) => parts.flatMap((part) => part.media.map(({ id }) => id));

/**
 * An upload has an id before its file arrives. Without this, one that failed would only show in a
 * month. Before the transaction, because asking a bucket takes a moment.
 */
async function checkFiles(db: Database, viewer: string, parts: NewPart[]) {
  const ids = mediaIdsOf(parts);
  if (ids.length === 0) return;
  const uploads = await db
    .selectFrom("media")
    .select(["key", "smallKey"])
    .where("id", "in", ids)
    .where("ownerId", "=", viewer)
    .execute();
  const keys = uploads.flatMap(({ key, smallKey }) => (smallKey ? [key, smallKey] : [key]));
  // GIFs from elsewhere have a whole address and no file here.
  const ours = keys.filter(typeOf);
  const arrived = await Promise.all(ours.map((key) => storage().has(key)));
  if (arrived.includes(false)) throw invalid("A photo or video hasn’t finished uploading.");
}

/** Checks and saves what someone wrote. Returns who is mentioned in it. */
async function insertWritten(
  tx: Database,
  written: NewPart[],
  post: Omit<InsertObject<DB, "posts">, "parts" | "hasMedia"> & { id: string; authorId: string },
) {
  const mediaIds = mediaIdsOf(written);
  const uploads =
    mediaIds.length > 0
      ? await tx
          .selectFrom("media")
          .selectAll()
          .where("id", "in", mediaIds)
          .where("ownerId", "=", post.authorId)
          .where("postId", "is", null)
          .forUpdate()
          .execute()
      : [];
  if (uploads.length !== mediaIds.length)
    throw invalid("A photo or video is missing. Remove it and add it again.");
  if (written.filter((part) => part.poll).length > 1) throw invalid("A post can have one poll.");

  const parts = written.map((part): StoredPart => {
    const typed = part.text.normalize("NFC").trimEnd();
    const text = isBlank(typed) ? "" : typed;
    const media = part.media.map(({ id, alt }) => {
      const { kind, key, smallKey, width, height, seconds, color } = uploads.find(
        (upload) => upload.id === id,
      )!;
      // The database only accepts these three.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const known = kind as StoredPart["media"][number]["kind"];
      return { id, kind: known, key, smallKey, width, height, seconds, alt, color };
    });
    if (text === "" && media.length === 0) throw invalid("Write something first.");
    if (text !== "" && !isValidText(text))
      throw invalid(`A post can have up to ${MAX_WEIGHT} characters.`);
    if (
      media.length > LIMITS.mediaPerPart ||
      (media.length > 1 && media.some(({ kind }) => kind !== "image"))
    )
      throw invalid(`A post can have up to ${LIMITS.mediaPerPart} photos, one GIF or one video.`);
    if (part.poll && media.length > 0) throw invalid("A post can have a poll or photos, not both.");
    const poll = part.poll
      ? { options: part.poll.options.map(oneLine), minutes: part.poll.minutes }
      : null;
    if (poll?.options.includes("")) throw invalid("One of the choices in your poll is empty.");
    const link =
      part.noLink || media.length > 0
        ? undefined
        : parseEntities(text).findLast(({ type }) => type === "url");
    return { text, media, poll, link: link?.value ?? null };
  });

  await tx
    .insertInto("posts")
    .values({
      ...post,
      parts: toJson(parts),
      hasMedia: mediaIds.length > 0,
      // A reply is out from the start. For everything else the publisher does this on the day.
      ...(post.kind === "reply" && {
        search: searchable(parts.map(({ text }) => text).join("\n")),
      }),
    })
    .execute();
  if (mediaIds.length > 0)
    await tx.updateTable("media").set({ postId: post.id }).where("id", "in", mediaIds).execute();

  const handles = parts.flatMap(({ text }) =>
    parseEntities(text).flatMap(({ type, value }) =>
      type === "mention" ? value.toLowerCase() : [],
    ),
  );
  if (handles.length === 0) return [];
  const mentioned = await tx
    .insertInto("postPeople")
    .columns(["postId", "userId", "how"])
    .expression(
      tx
        .selectFrom("users")
        .select((eb) => [eb.val(post.id).as("postId"), "id as userId", eb.val("mention").as("how")])
        .where(sql`lower(handle)`, "in", handles)
        .where("id", "<>", post.authorId),
    )
    .returning("userId")
    .execute();
  return mentioned.map(({ userId }) => userId);
}
