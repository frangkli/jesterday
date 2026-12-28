import { randomUUID } from "node:crypto";

import { inject } from "vite-plus/test";

import { copy, drop, urlOf } from "./postgres.ts";

declare module "vite-plus/test" {
  export interface ProvidedContext {
    /** The database that global-setup.ts prepared. */
    template: string;
  }
}

/** A fresh database with all tables. */
export async function createDatabase() {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await copy(inject("template"), name);
  return { url: urlOf(name), drop: () => drop(name) };
}
