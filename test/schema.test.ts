import { readFile } from "node:fs/promises";

import { expect, test } from "vite-plus/test";

import { FILE, generate } from "../scripts/types.ts";
import { createDatabase } from "./database.ts";

test("the types are those of the tables", async () => {
  const { url, drop } = await createDatabase();
  const types = await generate(url);
  await drop();
  expect(types, "Run `vp run db:types`").toBe(await readFile(FILE, "utf8"));
});
