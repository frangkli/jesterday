import { spawn } from "node:child_process";
import { once } from "node:events";

import { expect } from "@playwright/test";

const answer = (port: number) =>
  fetch(`http://127.0.0.1:${port}/health`).then(
    ({ status }) => status,
    () => null,
  );

export async function requireFree(port: number) {
  if (await answer(port)) throw new Error(`Port ${port} is taken. Choose others with E2E_PORT.`);
}

/** Starts the production build on a port and waits until it is healthy. */
export async function startApp(port: number, env: Record<string, string>) {
  await requireFree(port);
  const child = spawn(process.execPath, [".output/server/index.mjs"], {
    env: { ...process.env, CI: "", PORT: String(port), PUBLISH_EVERY_MS: "100", ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const exit = once(child, "exit");
  // Also when a test run is stopped or fails to start.
  process.once("exit", () => child.kill("SIGKILL"));
  await expect.poll(() => answer(port), { intervals: [50], timeout: 15_000 }).toBe(200);
  return {
    /** The next one can have the port. */
    async stop() {
      child.kill("SIGKILL");
      await exit;
    },
  };
}
