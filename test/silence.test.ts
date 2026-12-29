import net from "node:net";

import { sql } from "kysely";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { listenAnywhere } from "./port.ts";
import { listen, startServer, stopServers } from "./server.ts";
import { createWorld, type World } from "./world.ts";

let world: World;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(async () => {
  stopServers();
  await world.end();
});

test("a lost connection fails the transaction that used it, and nothing else", async () => {
  const lost = world.db.transaction().execute(async (tx) => {
    const { rows } = await sql<{ pid: number }>`SELECT pg_backend_pid() AS pid`.execute(tx);
    await sql`SELECT pg_terminate_backend(${rows[0]!.pid}, 1000)`.execute(world.db);
    await sql`SELECT 1`.execute(tx);
  });
  await expect(lost).rejects.toThrow(/connection/i);
  await sql`SELECT 1`.execute(world.db);
});

/** Stands between the server and Postgres, and can fall silent without closing a connection. */
async function startProxy(database: URL) {
  let ends: net.Socket[] = [];
  const proxy = net.createServer((near) => {
    const far = net.connect(Number(database.port), database.hostname);
    near.pipe(far).pipe(near);
    for (const end of [near, far]) end.on("error", () => {});
    ends.push(near, far);
  });
  const url = new URL(database);
  url.host = `127.0.0.1:${await listenAnywhere(proxy)}`;
  return {
    url: url.href,
    /** For good on every connection there is now. New ones work. */
    fallSilent() {
      for (const end of ends) end.unpipe().resume();
      ends = [];
    },
    close: () => proxy.close(),
  };
}

test("posts still go out when the database stops answering", { timeout: 60_000 }, async () => {
  const proxy = await startProxy(new URL(world.url));
  const { url } = await startServer({ DATABASE_URL: proxy.url, PUBLISH_EVERY_MS: "20" });
  const { events } = await listen(url);
  proxy.fallSilent();

  const id = await world.post(await world.person("ann"), { waiting: true });
  await sql`UPDATE posts SET due_at = now() WHERE id = ${id}`.execute(world.db);
  const waiting = world.db.selectFrom("posts").select("id").where("publishedAt", "is", null);
  await expect.poll(() => waiting.execute(), { timeout: 30_000 }).toEqual([]);
  // Open pages hear that they may have missed something.
  await expect
    .poll(() => events.filter(({ kind }) => kind === "resync"), { timeout: 10_000 })
    .toHaveLength(2);
  expect((await fetch(`${url}/health`)).status).toBe(200);
  proxy.close();
});
