import { sql } from "kysely";

import type { Draft, DraftBody } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { invalid } from "../errors.ts";
import { toJson } from "./parts.ts";
import { lockWriter } from "./write.ts";

const MAX_DRAFTS = 100;
/** Room for 25 parts full of photos with descriptions. */
const MAX_SIZE = 500_000;

const COLUMNS = ["id", "updatedAt", "body"] as const;
const toDraft = ({ id, updatedAt, body }: { id: string; updatedAt: Date; body: DraftBody }) => ({
  id,
  updatedAt: updatedAt.toISOString(),
  body,
});

export async function listDrafts(db: Database, viewer: string): Promise<Draft[]> {
  const rows = await db
    .selectFrom("drafts")
    .select(COLUMNS)
    .where("userId", "=", viewer)
    .orderBy("updatedAt", "desc")
    .execute();
  return rows.map(toDraft);
}

export async function saveDraft(
  db: Database,
  viewer: string,
  { id, body }: { id: string; body: DraftBody },
): Promise<Draft> {
  const json = toJson(body);
  if (json.length > MAX_SIZE) throw invalid("This draft is too long to save.");
  return db.transaction().execute(async (tx) => {
    await lockWriter(tx, viewer);
    const others = await tx
      .selectFrom("drafts")
      .select(sql<number>`count(*)::int`.as("count"))
      .where("userId", "=", viewer)
      .where("id", "<>", id)
      .executeTakeFirstOrThrow();
    if (others.count >= MAX_DRAFTS)
      throw invalid(`You can keep ${MAX_DRAFTS} drafts. Delete one first.`);
    const saved = await tx
      .insertInto("drafts")
      .values({ id, userId: viewer, body: json })
      .onConflict((conflict) =>
        conflict
          .column("id")
          .doUpdateSet({ body: json, updatedAt: sql<Date>`now()` })
          .where("drafts.userId", "=", viewer),
      )
      .returning(COLUMNS)
      .executeTakeFirst();
    // Someone else's id. It says no more than that.
    if (!saved) throw invalid("This couldn’t be saved. Try again.");
    return toDraft(saved);
  });
}

export async function removeDraft(db: Database, viewer: string, id: string) {
  await db.deleteFrom("drafts").where("id", "=", id).where("userId", "=", viewer).execute();
}
