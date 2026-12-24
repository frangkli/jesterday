import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";

import { expect, vi } from "vite-plus/test";

const children: ChildProcess[] = [];

async function freePort() {
  const server = net.createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  server.close();
  if (!address || typeof address === "string") throw new Error("no port");
  return address.port;
}

/** Starts the production build on a free port and waits until it is healthy. Run `vp build` first. */
export async function startServer(env: Record<string, string>) {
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
    stdio: ["ignore", "ignore", "inherit"],
  });
  children.push(child);
  // Not `expect.poll`, which only works inside a test.
  await vi.waitFor(async () => expect((await fetch(`${url}/health`)).status).toBe(200), {
    timeout: 10_000,
    interval: 50,
  });
  return { url, child };
}

export function stopServers() {
  for (const child of children) child.kill("SIGKILL");
}
