import type { TestProject } from "vite-plus/test/node";

import { createEmpty, drop } from "./postgres.ts";

export default async function setup(project: TestProject) {
  const template = `template_${process.pid}`;
  await createEmpty(template);
  project.provide("template", template);
  return () => drop(template);
}
