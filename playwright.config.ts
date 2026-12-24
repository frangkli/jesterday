import { defineConfig, devices } from "@playwright/test";

if (!process.env.DATABASE_URL) process.loadEnvFile(".env.development");

export default defineConfig({
  testDir: "e2e",
  workers: 1, // Every test uses the same database, so posts from one would show up in another.
  use: {
    ...devices["Desktop Chrome"],
    // On NixOS point this at an installed Chrome. Elsewhere Playwright uses its own download.
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
  },
});
