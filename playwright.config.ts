import { defineConfig, devices } from "@playwright/test";

if (!process.env.DATABASE_URL) process.loadEnvFile(".env.development");
// Its browser lives in node_modules, like every other tool of this project.
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";

export default defineConfig({
  testDir: "e2e",
  workers: 1, // Every test uses the same database, so posts from one would show up in another.
  use: {
    ...devices["Desktop Chrome"],
  },
});
