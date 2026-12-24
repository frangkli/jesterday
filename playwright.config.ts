import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

// The first file to name something wins.
for (const file of [".env.development.local", ".env.development"])
  if (existsSync(file)) process.loadEnvFile(file);

const port = process.env.E2E_PORT ?? "3199";
const baseURL = `http://localhost:${port}`;

/** Runs against a production build and the sample data: `vp run db`, then `vp run test:e2e`. */
export default defineConfig({
  testDir: "e2e",
  workers: 1, // Every test uses the same database, so posts from one would show up in another.
  webServer: {
    command: "node .output/server/index.mjs",
    url: `${baseURL}/health`,
    env: { PORT: port, PUBLISH_EVERY_MS: "100" },
  },
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    timezoneId: "America/Los_Angeles",
    trace: "retain-on-failure",
    // On NixOS point this at an installed Chrome. Elsewhere Playwright uses its own download.
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
  },
});
