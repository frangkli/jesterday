import { sql } from "kysely";

import type { ReportReason } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { type Database, transact } from "./db.ts";
import { invalid, notFound } from "./errors.ts";
import { checkPace, DAY } from "./pace.ts";
import { loadPeople } from "./people/read.ts";
import { findPost } from "./posts/read.ts";

export async function reportPost(db: Database, viewer: string, id: string, reason: ReportReason) {
  const { authorId } = await findPost(db, viewer, id);
  await save(db, { reporterId: viewer, userId: authorId, postId: id, reason });
}

export async function reportPerson(db: Database, viewer: string, id: string, reason: ReportReason) {
  if (!(await loadPeople(db, [id])).has(id)) throw notFound("This person");
  await save(db, { reporterId: viewer, userId: id, postId: null, reason });
}

interface Report {
  reporterId: string;
  userId: string;
  postId: string | null;
  reason: ReportReason;
}

/** Reporting the same thing again only changes the reason. */
async function save(db: Database, report: Report) {
  if (report.reporterId === report.userId) throw invalid("You can’t report yourself.");
  await transact(db, async (tx) => {
    await checkPace(
      tx,
      report.reporterId,
      "reports",
      sql`SELECT created_at AS at FROM reports WHERE reporter_id = ${report.reporterId}`,
      { most: 50, ...DAY },
    );
    await tx
      .insertInto("reports")
      .values({ id: newId(), ...report })
      .onConflict((conflict) =>
        conflict.columns(["reporterId", "userId", "postId"]).doUpdateSet({ reason: report.reason }),
      )
      .execute();
  });
}
