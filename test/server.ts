import { type ChildProcess, spawn } from "node:child_process";
import net from "node:net";

import { expect, vi } from "vite-plus/test";

import { createApi } from "#/shared/client.ts";
import type { LiveEvent } from "#/shared/contract.ts";

import { requireBuild } from "./build.ts";
import { listenAnywhere } from "./port.ts";

const children: ChildProcess[] = [];

async function freePort() {
  const server = net.createServer();
  const port = await listenAnywhere(server);
  server.close();
  return port;
}

/** Starts the production build on a free port and waits until it is healthy. */
export async function startServer(env: Record<string, string>) {
  requireBuild();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [".output/server/index.mjs"], {
    env: {
      ...process.env,
      // As in Railway's image, where it switches off Nitro's own clean shutdown.
      CI: "true",
      // Vitest sets it, and Nitro takes it for its own.
      TEST: "",
      PORT: String(port),
      ...env,
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  // Through the console, so it only shows under a test that fails. Some break the server on purpose.
  child.stderr.on("data", (words: Buffer) => console.error(words.toString()));
  children.push(child);
  // Not `expect.poll`, which only works inside a test.
  await vi.waitFor(async () => expect((await fetch(`${url}/health`)).status).toBe(200), {
    timeout: 10_000,
    interval: 50,
  });
  return { url, child };
}

/** A page that stays open. Collects what the server says and how the stream ended. */
export async function listen(url: string) {
  const events: LiveEvent[] = [];
  const stream = await createApi({ origin: url }).live();
  const ended = (async () => {
    for await (const event of stream) events.push(event);
  })().then(
    () => "clean" as const,
    () => "broken" as const,
  );
  await expect.poll(() => events[0]).toEqual({ kind: "resync" });
  return { events, ended };
}

export function stopServers() {
  for (const child of children) child.kill("SIGKILL");
}
