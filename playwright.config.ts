import { defineConfig, devices } from "@playwright/test";

import { place } from "./e2e/place.ts";

// Its browser lives in node_modules, like every other tool of this project.
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
// Every worker reads this file too. Its tests look into its database, and some start another server.
Object.assign(process.env, place.env);

/** Runs against the production build: `vp run test:e2e`, or `vp build` once before. */
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.ts",
  testIgnore: "**/e2e/deploy/**", // Has a config of its own.
  workers: 4,
  timeout: 60_000, // GitHub's machines take three times as long as ours.
  expect: { timeout: 10_000 }, // A page asks for new posts up to 4 s after one went out.
  forbidOnly: Boolean(process.env.CI), // One `test.only` left behind would skip all others.
  use: {
    ...devices["Desktop Chrome"],
    baseURL: place.url,
    timezoneId: "America/Los_Angeles",
    trace: "retain-on-failure",
  },
});
