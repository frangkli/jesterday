import type { TestProject } from "vite-plus/test/node";

import { migrate } from "../scripts/migrate.ts";
import { admin, urlFor } from "./database.ts";

export default async function setup(project: TestProject) {
  if (!process.env.DATABASE_URL) process.loadEnvFile(".env.development");
  const adminUrl = process.env.DATABASE_URL!;
  const template = `template_${process.pid}`;
  await admin(adminUrl, `CREATE DATABASE ${template}`);
  await migrate(urlFor(adminUrl, template));
  project.provide("postgres", { admin: adminUrl, template });
  return () => admin(adminUrl, `DROP DATABASE ${template} WITH (FORCE)`);
}
