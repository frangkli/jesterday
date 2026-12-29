import { ORPCError } from "@orpc/server";
import { sql } from "kysely";

import { removeProfile } from "#/server/auth/profile.ts";
import { connect, type Database } from "#/server/db.ts";
import { envOrExit } from "#/server/env.ts";
import { logFailure } from "#/server/errors.ts";
import { findByHandle, loadProfile } from "#/server/people/profile.ts";
import { loadPeople } from "#/server/people/read.ts";
import { isGone, loadPosts, requirePost } from "#/server/posts/read.ts";
import { removePost } from "#/server/posts/remove.ts";
import { oneLine } from "#/server/text.ts";

/** Whoever runs the site sees what a visitor sees. A post that waits is nobody's business but its author's. */
const VISITOR = null;

const HELP = `What you can do:
  reports                         What people reported, the most reported first
  dismiss <post or person>        There is nothing wrong with it: forget its reports
  remove-post <post>              Delete a post or a reply, as its author would
  remove-person <person> --sure   Delete someone, with everything they made and their account

A post is its address, and a person their handle or the address of their profile.`;

const postIn = (text: string) => /\/post\/([0-9a-z]{16})\b/.exec(text)?.[1];
const handleIn = (text: string) => /^(?:https?:\/\/[^/]+\/|@)?(\w+)\/?$/.exec(text)?.[1] ?? text;

/** Does one thing and returns what to say about it. `site` is where the addresses it shows begin. */
export async function moderate(db: Database, site: string, [what, whom = "", ...more]: string[]) {
  if (what === "reports") return listReports(db, site);
  if (!whom) return HELP;
  if (what === "dismiss") return dismiss(db, whom);
  if (what === "remove-post") {
    const { id, kind, author } = await requirePost(db, VISITOR, postIn(whom) ?? "");
    await removePost(db, author.id, id);
    return kind === "reply"
      ? `The reply by @${author.handle} is gone.`
      : `The post by @${author.handle} is gone. Feeds say that something was deleted, and not what or by whom.`;
  }
  if (what === "remove-person") return removePerson(db, whom, more.includes("--sure"));
  return HELP;
}

async function listReports(db: Database, site: string) {
  const { rows } = await sql<{
    userId: string;
    postId: string | null;
    reasons: string[];
    lastAt: Date;
  }>`
    SELECT user_id, post_id, array_agg(reason ORDER BY reason) AS reasons, max(created_at) AS last_at
    FROM reports GROUP BY user_id, post_id
    ORDER BY count(*) DESC, last_at DESC`.execute(db);
  const [people, posts] = await Promise.all([
    loadPeople(
      db,
      rows.map(({ userId }) => userId),
    ),
    loadPosts(
      db,
      VISITOR,
      rows.flatMap(({ postId }) => postId ?? []),
      { isWhole: true },
    ),
  ]);
  const found = rows.flatMap(({ userId, postId, reasons, lastAt }) => {
    const { name, handle } = people.get(userId)!;
    const post = postId === null ? null : posts.get(postId)!;
    // Its author was quicker.
    if (post && isGone(post)) return [];
    const times = [...new Set(reasons)].map((reason) => {
      const count = reasons.filter((other) => other === reason).length;
      return count === 1 ? reason : `${reason} (${count})`;
    });
    const files = post?.parts.flatMap(({ media }) => media).length ?? 0;
    const lines = [
      `${site}/${handle}${post ? `/post/${post.id}` : ""}`,
      `Reported for ${times.join(", ")}. The last time was on ${lastAt.toISOString().slice(0, 10)}.`,
      `${name} (@${handle})${post ? ` wrote: ${post.parts.map(({ text }) => oneLine(text)).join(" / ")}` : ""}`,
      ...(files > 0 ? [`With photos or videos: ${files}`] : []),
    ];
    return [lines.join("\n")];
  });
  return found.length > 0 ? found.join("\n\n") : "Nothing is reported.";
}

async function dismiss(db: Database, whom: string) {
  const postId = postIn(whom);
  const reports = db.deleteFrom("reports");
  const { numDeletedRows: count } = await (
    postId
      ? reports.where("postId", "=", postId)
      : reports
          .where("postId", "is", null)
          .where("userId", "=", await findByHandle(db, handleIn(whom)))
  ).executeTakeFirstOrThrow();
  return count === 0n ? "It wasn’t reported." : "Its reports are gone.";
}

async function removePerson(db: Database, whom: string, isSure: boolean) {
  const id = await findByHandle(db, handleIn(whom));
  const { name, handle, posts, followers, joinedAt } = await loadProfile(db, VISITOR, id);
  if (!isSure)
    return `${name} (@${handle}) is here since ${joinedAt.slice(0, 10)} and has ${posts} posts and ${followers} followers.
Everything they made goes with them, and nobody can bring it back. If you are sure:
  remove-person @${handle} --sure`;
  await removeProfile(db, id, handle);
  return `@${handle} is gone, with everything they made.`;
}

if (import.meta.main) {
  const { APP_URL = "http://localhost:3000", DATABASE_URL } = envOrExit();
  const db = connect(DATABASE_URL);
  try {
    console.log(await moderate(db, new URL(APP_URL).origin, process.argv.slice(2)));
  } catch (error) {
    // What the site would have said, such as that the post doesn't exist.
    if (error instanceof ORPCError) console.error(error.message);
    else logFailure("This", error);
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}
