import { type ChildProcess, spawn } from "node:child_process";

import { expect } from "@playwright/test";

/** Starts the production build on a port and waits until it is healthy. */
export async function startApp(name: string, port: number): Promise<ChildProcess> {
  const child = spawn(process.execPath, [".output/server/index.mjs"], {
    env: { ...process.env, CI: "", PORT: String(port), WORKER_NAME: name, PUBLISH_EVERY_MS: "100" },
    stdio: "ignore",
  });
  await expect
    .poll(async () => (await fetch(`http://127.0.0.1:${port}/health`).catch(() => null))?.status, {
      intervals: [50],
    })
    .toBe(200);
  return child;
}
