import { ORPCError } from "@orpc/server";
import { sql } from "kysely";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { addPeople, useDatabase } from "../../test/scene.ts";
import { hideFailure, notFound } from "./errors.ts";

const world = useDatabase();
let log = "";
beforeEach(() => {
  log = "";
  vi.spyOn(console, "error").mockImplementation((...said) => {
    log += said.join(" ");
  });
});
afterEach(() => vi.restoreAllMocks());

/** What people are told when this fails. */
async function told(act: () => Promise<unknown>) {
  const error = await act().catch((reason: unknown) => reason);
  try {
    hideFailure(error, { path: ["posts", "schedule"] });
  } catch (answer) {
    if (answer instanceof ORPCError) return answer.toJSON();
  }
  return null;
}

test("a failure has a number that finds it in the log, with the route, the kind and the place", async () => {
  const answer = await told(() => sql`SELECT 1 FROM nothing`.execute(world.db));
  expect(answer).toMatchObject({ code: "INTERNAL_SERVER_ERROR", status: 500 });
  const number = /number: ([0-9a-f]{8})$/.exec(answer!.message)?.[1];
  expect(log).toContain(
    `[api] posts.schedule failed, ${number}: error 42P01: relation "nothing" does not exist\n    at `,
  );
  expect(log).toContain("errors.test.ts");

  const cause = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
  await told(() => Promise.reject(new TypeError("fetch failed", { cause })));
  expect(log).toContain("TypeError: fetch failed");
  expect(log).toContain("because of Error ECONNREFUSED: connect ECONNREFUSED");
});

test("nothing that people wrote gets into the log", async () => {
  const { db } = world;
  await addPeople(db, "ann");
  const parts = JSON.stringify([{ text: "quokka" }]);
  // Postgres says the whole row in the first, and the value in the second.
  await told(() =>
    sql`INSERT INTO posts (id, author_id, kind, parts) VALUES ('a', 'ann', 'post', ${parts})`.execute(
      db,
    ),
  );
  expect(log).toContain('null value in column "due_at"');
  await told(() => sql`SELECT ${"quokka"}::text::timestamptz`.execute(db));
  expect(log).toContain("22007: a value was refused");
  expect(log).not.toContain("quokka");
});

test("what we answer on purpose is passed on, and is no failure", async () => {
  expect(await told(() => Promise.reject(notFound("This post")))).toBeNull();
  expect(log).toBe("");
});
