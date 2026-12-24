import { bucket, defineRailway, github, postgres, preserve, project, service } from "railway/iac";

export default defineRailway(() => {
  const db = postgres("postgres");
  const media = bucket("media", { region: "iad" });

  const web = service("web", {
    source: github("frangkli/jesterday", { branch: "main", checkSuites: true }), // Waits for CI.
    build: { builder: "RAILPACK", buildCommand: "pnpm run build", railpackVersion: "0.46.2" },
    // node, not `pnpm start`: SIGTERM reaches the server directly, and it uses less memory.
    start: "node .output/server/index.mjs",
    preDeploy: "node scripts/migrate.ts",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    deploy: {
      preDeployTimeoutSeconds: 300,
      overlapSeconds: 20, // Old and new both run, so migrations must suit the old code too.
      drainingSeconds: 30, // More than the server's own 25 second limit.
      restartPolicyType: "ALWAYS",
    },
    env: {
      DATABASE_URL: db.env.DATABASE_URL, // Private network.
      RAILPACK_PRUNE_DEPS: "1",
      CLERK_SECRET_KEY: preserve(),
      CLERK_PUBLISHABLE_KEY: preserve(),
      CLERK_JWT_KEY: preserve(),
    },
  });

  return project("jesterday", { resources: [db, media, web] });
});
