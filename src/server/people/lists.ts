import { sql } from "kysely";

import type { List, PersonCard } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { forbidden, invalid, notFound } from "../errors.ts";
import { oneLine } from "../text.ts";
import { pageOfPeople } from "./page.ts";
import { loadPeople, notBlocked, type Viewer } from "./read.ts";

const MOST_PINNED = 5;

/** A private list exists only for its owner, and nobody sees the lists of people they are apart from. */
const maySee = (viewer: Viewer) => sql<boolean>`(
  lists.owner_id = ${viewer} OR (NOT lists.private AND ${notBlocked(viewer, "lists.ownerId")})
)`;

function selectLists(db: Database, viewer: Viewer) {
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
      sql<number>`(SELECT count(*)::int FROM list_members WHERE list_id = lists.id)`.as("members"),
      sql<number>`(SELECT count(*)::int FROM list_follows WHERE list_id = lists.id)`.as(
        "followers",
      ),
    ])
    .where(maySee(viewer));
}

type Row = Awaited<ReturnType<ReturnType<typeof selectLists>["execute"]>>[number];

async function toLists(
  db: Database,
  rows: Row[],
  has?: (row: Row) => List["has"],
): Promise<List[]> {
  const owners = await loadPeople(
    db,
    rows.map((row) => row.ownerId),
  );
  return rows.map((row) => ({
    id: row.id,
    owner: owners.get(row.ownerId)!,
    name: row.name,
    description: row.description,
    private: row.private,
    members: row.members,
    followers: row.followers,
    mine: { following: row.following, pinned: row.pinnedAt !== null },
    has: has?.(row) ?? null,
  }));
}

/** Yours and the ones you follow, pinned first. `personId` fills in `has`, in your own lists. */
export async function allLists(db: Database, viewer: string, personId?: string): Promise<List[]> {
  const rows = await selectLists(db, viewer)
    .where("mine.userId", "is not", null)
    .orderBy("mine.pinnedAt", (order) => order.asc().nullsLast())
    .orderBy("mine.createdAt", "desc")
    .orderBy("lists.id", "desc")
    .execute();
  if (personId === undefined) return toLists(db, rows);
  const holding = await db
    .selectFrom("listMembers")
    .select("listId")
    .where("userId", "=", personId)
    .where(
      "listId",
      "in",
      rows.map((row) => row.id),
    )
    .execute();
  const ids = new Set(holding.map((row) => row.listId));
  return toLists(db, rows, (row) => (row.ownerId === viewer ? ids.has(row.id) : null));
}

export async function getList(db: Database, viewer: Viewer, id: string): Promise<List> {
  const rows = await selectLists(db, viewer).where("lists.id", "=", id).execute();
  const [list] = await toLists(db, rows);
  if (!list) throw notFound("This list");
  return list;
}

/** For changing a list. Others hear that it does not exist, or that it is not theirs if they may see it. */
async function requireOwn(db: Database, viewer: string, id: string) {
  const { owner } = await getList(db, viewer, id);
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
  await db.transaction().execute(async (tx) => {
    await tx
      .insertInto("lists")
      .values({ ...tidy(list), ownerId: viewer })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
    await requireOwn(tx, viewer, list.id);
    await tx
      .insertInto("listFollows")
      .values({ userId: viewer, listId: list.id })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  });
  return getList(db, viewer, list.id);
}

export async function updateList(db: Database, viewer: string, list: ListFields): Promise<List> {
  const { id, ...fields } = tidy(list);
  await requireOwn(db, viewer, id);
  await db.transaction().execute(async (tx) => {
    await tx.updateTable("lists").set(fields).where("id", "=", id).execute();
    // Nobody else keeps a list that became private, even if it opens again.
    if (fields.private)
      await tx
        .deleteFrom("listFollows")
        .where("listId", "=", id)
        .where("userId", "<>", viewer)
        .execute();
  });
  return getList(db, viewer, id);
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
  await getList(db, viewer, id);
  const table = what === "members" ? "listMembers" : "listFollows";
  return pageOfPeople(
    db,
    viewer,
    {
      table,
      person: "userId",
      where: sql`list_id = ${id} AND ${notBlocked(viewer, `${table}.userId`)}`,
    },
    cursor,
  );
}

export async function setMember(
  db: Database,
  viewer: string,
  id: string,
  personId: string,
  on: boolean,
) {
  await requireOwn(db, viewer, id);
  if (!on) {
    await db
      .deleteFrom("listMembers")
      .where("listId", "=", id)
      .where("userId", "=", personId)
      .execute();
    return;
  }
  const person = await db
    .selectFrom("users")
    .select(notBlocked(viewer, "users.id").as("reachable"))
    .where("id", "=", personId)
    .executeTakeFirst();
  if (!person) throw notFound("This person");
  if (!person.reachable) throw forbidden("You can’t add this person to a list.");
  await db
    .insertInto("listMembers")
    .values({ listId: id, userId: personId })
    .onConflict((conflict) => conflict.doNothing())
    .execute();
}

export async function followList(db: Database, viewer: string, id: string, on: boolean) {
  const { owner } = await getList(db, viewer, id);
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
  await getList(db, viewer, id);
  await db.transaction().execute(async (tx) => {
    // Holds your own row, so that two pins at once can't both be the fifth.
    await tx.selectFrom("users").where("id", "=", viewer).select("id").forNoKeyUpdate().execute();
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
