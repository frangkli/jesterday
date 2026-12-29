import { type RawBuilder, sql } from "kysely";

import type { List, PersonCard } from "#/shared/contract.ts";

import { type Database, transact } from "../db.ts";
import { forbidden, invalid, notFound } from "../errors.ts";
import { checkPace, DAY, lockPerson } from "../pace.ts";
import { oneLine } from "../text.ts";
import { loadPeople, notBlocked, pageOfPeople, type Viewer } from "./read.ts";

const MOST_PINNED = 5;
const MOST_JOINED = 100;
const MOST_LISTS = 50;
const MOST_MEMBERS = 1000;

/** A private list exists only for its owner, and nobody sees the lists of people they are apart from. */
const maySee = (viewer: Viewer) => sql<boolean>`(
  lists.owner_id = ${viewer} OR (NOT lists.private AND ${notBlocked(viewer, "lists.ownerId")})
)`;

const isIn = (personId: string | null) =>
  sql<boolean>`EXISTS (SELECT FROM list_members WHERE list_id = lists.id AND user_id = ${personId})`;

/** With `personId`, `has` says whether they are in it, for your own lists only. */
function selectLists(db: Database, viewer: Viewer, personId: string | null = null) {
  return db
    .selectFrom("lists")
    .leftJoin("listFollows as mine", (join) =>
      join.onRef("mine.listId", "=", "lists.id").on("mine.userId", "=", viewer),
    )
    .select([
      "lists.id",
      "lists.ownerId",
      "lists.name",
      "lists.description",
      "lists.private",
      "mine.pinnedAt",
      sql<boolean>`mine.user_id IS NOT NULL`.as("following"),
      isIn(viewer).as("member"),
      sql<number>`(SELECT count(*)::int FROM list_members WHERE list_id = lists.id)`.as("members"),
      sql<number>`(SELECT count(*)::int FROM list_follows WHERE list_id = lists.id)`.as(
        "followers",
      ),
      sql<boolean | null>`CASE WHEN lists.owner_id = ${viewer} AND ${personId}::text IS NOT NULL
        THEN ${isIn(personId)}
      END`.as("has"),
    ])
    .where(maySee(viewer));
}

type Row = Awaited<ReturnType<ReturnType<typeof selectLists>["execute"]>>[number];

async function toLists(db: Database, rows: Row[]): Promise<List[]> {
  const owners = await loadPeople(
    db,
    rows.map((row) => row.ownerId),
  );
  return rows.flatMap((row) => {
    const owner = owners.get(row.ownerId);
    // Whoever deletes their account at this moment takes their lists with them.
    if (!owner) return [];
    return {
      id: row.id,
      owner,
      name: row.name,
      description: row.description,
      private: row.private,
      members: row.members,
      followers: row.followers,
      mine: { following: row.following, pinned: row.pinnedAt !== null, member: row.member },
      has: row.has,
    };
  });
}

/** Yours and the ones you follow, pinned first. */
export async function loadLists(db: Database, viewer: string, personId?: string): Promise<List[]> {
  const rows = await selectLists(db, viewer, personId)
    .where("mine.userId", "is not", null)
    .orderBy("mine.pinnedAt", (order) => order.asc().nullsLast())
    .orderBy("mine.createdAt", "desc")
    .orderBy("lists.id", "desc")
    .execute();
  return toLists(db, rows);
}

/** What other people put the viewer in, the latest first. A private list stays a secret. */
export async function listJoined(db: Database, viewer: string): Promise<List[]> {
  const rows = await selectLists(db, viewer)
    .innerJoin("listMembers", "listMembers.listId", "lists.id")
    .where("listMembers.userId", "=", viewer)
    .where("lists.ownerId", "<>", viewer)
    .orderBy("listMembers.createdAt", "desc")
    .orderBy("lists.id", "desc")
    .limit(MOST_JOINED)
    .execute();
  return toLists(db, rows);
}

export async function loadList(db: Database, viewer: Viewer, id: string): Promise<List> {
  const rows = await selectLists(db, viewer).where("lists.id", "=", id).execute();
  const [list] = await toLists(db, rows);
  if (!list) throw notFound("This list");
  return list;
}

/** For changing a list. Others hear that it does not exist, or that it is not theirs if they may see it. */
async function requireOwn(db: Database, viewer: string, id: string) {
  const { owner } = await loadList(db, viewer, id);
  if (owner.id !== viewer) throw forbidden("Only its owner can change this list.");
}

interface ListFields {
  id: string;
  name: string;
  description: string;
  private: boolean;
}

function tidy(list: ListFields): ListFields {
  const name = oneLine(list.name);
  if (!name) throw invalid("Give the list a name.");
  return { ...list, name, description: oneLine(list.description) };
}

/** The client picks the id, so sending the same list twice still makes one. */
export async function createList(db: Database, viewer: string, list: ListFields): Promise<List> {
  await transact(db, async (tx) => {
    await lockPerson(tx, viewer);
    await tx
      .insertInto("lists")
      .values({ ...tidy(list), ownerId: viewer })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
    await requireOwn(tx, viewer, list.id);
    if ((await count(tx, sql`lists WHERE owner_id = ${viewer}`)) > MOST_LISTS)
      throw invalid(`You can make ${MOST_LISTS} lists. Delete one first.`);
    await tx
      .insertInto("listFollows")
      .values({ userId: viewer, listId: list.id })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  });
  return loadList(db, viewer, list.id);
}

export async function updateList(db: Database, viewer: string, list: ListFields): Promise<List> {
  const { id, ...fields } = tidy(list);
  await requireOwn(db, viewer, id);
  await transact(db, async (tx) => {
    await tx.updateTable("lists").set(fields).where("id", "=", id).execute();
    // Nobody else keeps a list that became private, even if it opens again.
    if (fields.private)
      await tx
        .deleteFrom("listFollows")
        .where("listId", "=", id)
        .where("userId", "<>", viewer)
        .execute();
  });
  return loadList(db, viewer, id);
}

export async function removeList(db: Database, viewer: string, id: string) {
  await requireOwn(db, viewer, id);
  await db.deleteFrom("lists").where("id", "=", id).execute();
}

export async function listPeople(
  db: Database,
  viewer: Viewer,
  id: string,
  what: "members" | "followers",
  cursor?: string,
): Promise<{ items: PersonCard[]; next: string | null }> {
  await loadList(db, viewer, id);
  return pageOfPeople(db, viewer, cursor, {
    from: what === "members" ? sql`list_members person` : sql`list_follows person`,
    where: sql`list_id = ${id} AND ${notBlocked(viewer, "person.userId")}`,
    id: "person.userId",
    at: "person.createdAt",
  });
}

/** Only the owner decides who is in a list. But everyone may leave, and then stays out of it. */
export async function setMember(
  db: Database,
  viewer: string,
  id: string,
  personId: string,
  on: boolean,
) {
  if (on) return addMember(db, viewer, id, personId);
  if (personId !== viewer) await requireOwn(db, viewer, id);
  await transact(db, async (tx) => {
    const gone = await tx
      .deleteFrom("listMembers")
      .where("listId", "=", id)
      .where("userId", "=", personId)
      .returning(["listId", "userId"])
      .execute();
    if (personId === viewer && gone.length > 0)
      await tx
        .insertInto("listLeavers")
        .values(gone)
        .onConflict((conflict) => conflict.doNothing())
        .execute();
  });
}

function addMember(db: Database, viewer: string, listId: string, userId: string) {
  return transact(db, async (tx) => {
    await requireOwn(tx, viewer, listId);
    const person = await tx
      .selectFrom("users")
      .select(notBlocked(viewer, "users.id").as("reachable"))
      .where("id", "=", userId)
      .executeTakeFirst();
    if (!person) throw notFound("This person");
    if (!person.reachable) throw forbidden("You can’t add this person to a list.");
    // They see the name of the list among those they are in.
    await checkPace(
      tx,
      viewer,
      "people in lists",
      sql`SELECT list_members.created_at AS at FROM list_members JOIN lists ON lists.id = list_id
        WHERE owner_id = ${viewer}`,
      { most: 400, ...DAY },
    );
    await tx
      .insertInto("listMembers")
      .values({ listId, userId })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
    if ((await count(tx, sql`list_members WHERE list_id = ${listId}`)) > MOST_MEMBERS)
      throw invalid(`A list can have ${MOST_MEMBERS} people. Remove someone first.`);
    // Only now, because they may have left while this was on its way. Your own list you can always leave.
    const left = sql`list_leavers WHERE list_id = ${listId} AND user_id = ${userId}`;
    if (userId !== viewer && (await count(tx, left)) > 0)
      throw forbidden("They left this list, so you can’t add them again.");
  });
}

async function count(tx: Database, from: RawBuilder<unknown>) {
  const { rows } = await sql<{ count: number }>`SELECT count(*)::int AS count FROM ${from}`.execute(
    tx,
  );
  return rows[0]!.count;
}

export async function followList(db: Database, viewer: string, id: string, on: boolean) {
  const { owner } = await loadList(db, viewer, id);
  if (on)
    await db
      .insertInto("listFollows")
      .values({ userId: viewer, listId: id })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  else if (owner.id === viewer) throw invalid("You always follow your own lists.");
  else
    await db
      .deleteFrom("listFollows")
      .where("userId", "=", viewer)
      .where("listId", "=", id)
      .execute();
}

/** Pinning a list also follows it. */
export async function pinList(db: Database, viewer: string, id: string, on: boolean) {
  await loadList(db, viewer, id);
  await transact(db, async (tx) => {
    await lockPerson(tx, viewer);
    const pinned = await tx
      .selectFrom("listFollows")
      .select("listId")
      .where("userId", "=", viewer)
      .where("pinnedAt", "is not", null)
      .execute();
    if (on === pinned.some((list) => list.listId === id)) return;
    if (on && pinned.length >= MOST_PINNED)
      throw invalid(`You can pin ${MOST_PINNED} lists. Unpin one first.`);
    const pinnedAt = on ? sql<Date>`now()` : null;
    await tx
      .insertInto("listFollows")
      .values({ userId: viewer, listId: id, pinnedAt })
      .onConflict((conflict) => conflict.columns(["userId", "listId"]).doUpdateSet({ pinnedAt }))
      .execute();
  });
}

/** They are in the order of when they were pinned, so a new order is new times. */
export async function orderPinned(db: Database, viewer: string, ids: string[]) {
  await sql`
    UPDATE list_follows SET pinned_at = now() - interval '1 second' * place.up
    FROM (
      SELECT list_id AS id,
        row_number() OVER (ORDER BY array_position(${ids}::text[], list_id) DESC NULLS FIRST, pinned_at DESC) AS up
      FROM list_follows WHERE user_id = ${viewer} AND pinned_at IS NOT NULL
    ) place
    WHERE user_id = ${viewer} AND list_id = place.id
  `.execute(db);
}
