import { once } from "node:events";
import http from "node:http";

import { sql } from "kysely";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { signInAs } from "#/server/local/session.ts";
import type { LiveEvent } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { listen, startServer, stopServers } from "./server.ts";
import { createWorld, type World } from "./world.ts";

// Runs the production build twice against one database, like a deploy where old and new overlap.
let world: World;

beforeAll(async () => {
  world = await createWorld();
  // Which process published what, as the database saw it.
  await sql`CREATE TABLE published (post_id text, process text)`.execute(world.db);
  await sql`
    CREATE FUNCTION note_published() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      INSERT INTO published VALUES (NEW.id, current_setting('application_name'));
      RETURN NULL;
    END $$`.execute(world.db);
  await sql`
    CREATE TRIGGER note_published AFTER UPDATE OF published_at ON posts
    FOR EACH ROW EXECUTE FUNCTION note_published()`.execute(world.db);
});
afterAll(async () => {
  stopServers();
  await world.end();
});

function startApp(name: string) {
  const database = new URL(world.url);
  database.searchParams.set("application_name", name);
  return startServer({
    DATABASE_URL: database.href,
    LOCAL_TOOLS: "true",
    PUBLISH_EVERY_MS: "20",
  });
}

/** Quotes of one post that mention one person, by ten writers, due at once. */
async function addDue(count: number, writers: string[], quoteId: string, mentioned: string) {
  const posts = Array.from({ length: count }, (_, n) => ({
    id: newId(),
    authorId: writers[n % writers.length]!,
    kind: "post" as const,
    parts: JSON.stringify([{ text: `Post ${n} #busy`, media: [], poll: null, link: null }]),
    quoteId,
    dueAt: new Date(),
  }));
  await world.db.transaction().execute(async (tx) => {
    await tx.insertInto("posts").values(posts).execute();
    await tx
      .insertInto("postPeople")
      .values(posts.map((post) => ({ postId: post.id, userId: mentioned, how: "mention" })))
      .execute();
  });
  return posts.map((post) => post.id);
}

const allOut = () =>
  expect
    .poll(
      () =>
        world.db
          .selectFrom("posts")
          .select("id")
          .where("publishedAt", "is", null)
          .limit(1)
          .execute(),
      { timeout: 20_000 },
    )
    .toEqual([]);

test("two processes publish everything once, and one can leave", { timeout: 60_000 }, async () => {
  const writers = await Promise.all(
    Array.from({ length: 10 }, (_, n) => world.person(`writer${n}`)),
  );
  const [quoted, mentioned] = [await world.person("quoted"), await world.person("mentioned")];
  const post = await world.post(quoted);
  const [oldApp, newApp] = await Promise.all([startApp("old"), startApp("new")]);
  const [onOld, onNew] = [await listen(oldApp.url), await listen(newApp.url)];

  /** Exactly these, each once, with every effect once. */
  const expectOnce = async (ids: string[]) => {
    const { rows: published } = await sql<{
      postId: string;
    }>`SELECT post_id FROM published`.execute(world.db);
    expect(published.map((row) => row.postId).toSorted()).toEqual(ids.toSorted());
    const kinds = await world.db
      .selectFrom("notifications")
      .select(["kind", sql<number>`count(*)::int`.as("count")])
      .select(sql<number>`count(DISTINCT post_id)::int`.as("posts"))
      .groupBy("kind")
      .orderBy("kind")
      .execute();
    expect(kinds).toEqual(
      ["mention", "published", "quote"].map((kind) => ({
        kind,
        count: ids.length,
        posts: ids.length,
      })),
    );
    const tags = await world.db.selectFrom("hashtags").select("postId").execute();
    expect(tags).toHaveLength(ids.length);
    await world.expectRightCounts();
  };
  const expectHeardOnce = async (events: LiveEvent[], ids: string[]) => {
    const heard = () => events.flatMap((event) => (event.kind === "published" ? [event.id!] : []));
    await expect.poll(() => heard().length).toBeGreaterThanOrEqual(ids.length);
    expect(heard().toSorted()).toEqual(ids.toSorted());
  };

  // 2,000 fall due while both ask for work every 20 ms.
  const ids: string[] = [];
  for (let batch = 0; batch < 20; batch++)
    ids.push(...(await addDue(100, writers, post, mentioned)));
  await allOut();
  await expectOnce(ids);
  const { rows: shares } = await sql<{ process: string; count: number }>`
    SELECT process, count(*)::int AS count FROM published GROUP BY process ORDER BY process`.execute(
    world.db,
  );
  console.log("published by each process:", shares);
  expect(shares.map((share) => share.process)).toEqual(["new", "old"]);
  await expectHeardOnce(onOld.events, ids);
  await expectHeardOnce(onNew.events, ids);

  // A reply sent to the old process reaches a page that is connected to the new one.
  const reply = newId();
  const response = await fetch(`${oldApp.url}/api/v1/posts/${post}/replies`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: signInAs(mentioned).split(";")[0]! },
    body: JSON.stringify({ id: reply, text: "Hello from the old one" }),
  });
  expect(response.status).toBe(201);
  await expect
    .poll(() => onNew.events.at(-1))
    .toEqual({ kind: "reply", id: reply, parentId: post, rootId: post });

  // Told to stop in the middle of work, the old one finishes its batch, ends its stream and exits.
  const late = await addDue(500, writers, post, mentioned);
  const stopped = performance.now();
  oldApp.child.kill("SIGTERM");
  expect(await onOld.ended).toBe("clean");
  const [code] = await once(oldApp.child, "exit");
  console.log(`exited with ${code} after ${(performance.now() - stopped).toFixed(0)} ms`);
  expect(code).toBe(0);
  await allOut();
  await world.db.deleteFrom("notifications").where("kind", "=", "reply").execute();
  await expectOnce([...ids, ...late]);
});

test("a page that comes back to a server that stops doesn’t hold it up", async () => {
  const { url, child } = await startApp("stopping");
  const exit = once(child, "exit");
  // As a proxy does it: one connection, on which the second stream follows the first.
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  const ask = () => http.get(`${url}/api/v1/live`, { agent });
  const [first, second] = [ask(), ask()];
  first.on("response", (stream) => stream.resume());
  await once(first, "response");
  child.kill("SIGTERM");
  expect(await once(second, "error")).toMatchObject([{ code: "ECONNREFUSED" }]);
  expect(await exit).toEqual([0, null]);
});
