import { defineConfig, devices } from "@playwright/test";

process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0"; // As in ../../playwright.config.ts.

/** The image and deploy/compose.yaml, as on a server. Needs Docker: `vp run test:deploy`. */
export default defineConfig({
  timeout: 300_000, // Building the image comes first.
  expect: { timeout: 15_000 },
  use: {
    actionTimeout: 15_000,
    ...devices["Desktop Chrome"],
    baseURL: `https://localhost:${process.env.E2E_PORT ?? 3443}`,
    ignoreHTTPSErrors: true, // Caddy signs for localhost itself, and only its own machine trusts it.
    trace: "retain-on-failure",
  },
});
