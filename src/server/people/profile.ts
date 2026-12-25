import { sql } from "kysely";

import type { PersonCard, Profile } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { notFound } from "../errors.ts";
import { mediaUrl } from "../media/url.ts";
import { isLost } from "../posts/lost.ts";
import { loadCards, loadPeople, notBlocked, pageOfPeople, type Viewer } from "./read.ts";

/** Someone's id, or an error if nobody has this handle. */
export async function findByHandle(db: Database, handle: string): Promise<string> {
  const person = await db
    .selectFrom("users")
    .select("id")
    .where((eb) => eb(eb.fn("lower", ["handle"]), "=", handle.toLowerCase()))
    .executeTakeFirst();
  if (!person) throw notFound("This person");
  return person.id;
}

export async function loadProfile(db: Database, viewer: Viewer, id: string): Promise<Profile> {
  const [[card], about, waiting, known] = await Promise.all([
    loadCards(db, viewer, [id]),
    db
      .selectFrom("users")
      .select(["photo", "banner", "location", "website", "createdAt", "posts"])
      .where("id", "=", id)
      .executeTakeFirst(),
    viewer === id ? loadWaiting(db, id) : null,
    loadKnown(db, viewer, id),
  ]);
  if (!card || !about) throw notFound("This person");
  return {
    ...card,
    photo: about.photo ? mediaUrl(about.photo) : card.avatar,
    banner: mediaUrl(about.banner),
    location: about.location,
    website: about.website,
    joinedAt: about.createdAt.toISOString(),
    posts: about.posts,
    waiting,
    known,
  };
}

/** How many posts and reposts someone has waiting, and when the next one goes out. */
export async function loadWaiting(db: Database, id: string) {
  const { count, nextAt } = await db
    .selectFrom("posts")
    .select((eb) => [sql<number>`count(*)::int`.as("count"), eb.fn.min("dueAt").as("nextAt")])
    .where("authorId", "=", id)
    .where("publishedAt", "is", null)
    .where("deletedAt", "is", null)
    .where((eb) => eb.not(isLost))
    .executeTakeFirstOrThrow();
  return { count, nextAt: nextAt?.toISOString() ?? null };
}

async function loadKnown(db: Database, viewer: Viewer, id: string): Promise<Profile["known"]> {
  if (viewer === null || viewer === id) return { people: [], total: 0 };
  const rows = await db
    .selectFrom("follows")
    .select(["followerId", sql<number>`count(*) OVER ()::int`.as("total")])
    .where("followedId", "=", id)
    .where("followerId", "in", (eb) =>
      eb.selectFrom("follows").select("followedId").where("followerId", "=", viewer),
    )
    .orderBy("createdAt", "desc")
    .orderBy("followerId", "desc")
    .limit(3)
    .execute();
  const people = await loadPeople(
    db,
    rows.map((row) => row.followerId),
  );
  return {
    people: rows.flatMap((row) => people.get(row.followerId) ?? []),
    total: rows[0]?.total ?? 0,
  };
}

/** True if either of the two has blocked the other. */
export const areApart = async (db: Database, viewer: Viewer, id: string) => {
  const relation = (await loadCards(db, viewer, [id]))[0]?.relation;
  return relation ? relation.blocking || relation.blockedBy : false;
};

/** `known` are the followers that the viewer follows. Empty between people who blocked each other. */
export async function listConnections(
  db: Database,
  viewer: Viewer,
  id: string,
  what: "followers" | "following" | "known",
  cursor?: string,
): Promise<{ items: PersonCard[]; next: string | null }> {
  if (await areApart(db, viewer, id)) return { items: [], next: null };
  const person = what === "following" ? "follows.followedId" : "follows.followerId";
  const where = {
    followers: sql<boolean>`followed_id = ${id}`,
    following: sql<boolean>`follower_id = ${id}`,
    known: sql<boolean>`followed_id = ${id} AND follower_id IN (
      SELECT followed_id FROM follows WHERE follower_id = ${viewer}
    )`,
  }[what];
  return pageOfPeople(db, viewer, cursor, {
    from: sql`follows`,
    where: sql`${where} AND ${notBlocked(viewer, person)}`,
    id: person,
    at: "follows.createdAt",
  });
}
