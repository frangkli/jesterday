import {
  bucket,
  defineRailway,
  github,
  postgres,
  preserve,
  project,
  ref,
  service,
} from "railway/iac";

// What each setting is for is in src/server/env.ts. `preserve` keeps what was typed in on Railway.
export default defineRailway(() => {
  const db = postgres("postgres");
  const media = bucket("media", {
    region: "iad",
    // Browsers send photos and videos here themselves. What protects them is that every address is
    // signed for one file, so it doesn't matter which site asks.
    corsRules: [
      {
        origins: ["*"],
        methods: ["GET", "HEAD", "PUT"],
        allowedHeaders: ["*"],
        maxAgeSeconds: 3600,
      },
    ],
  });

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
      APP_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
      RAILPACK_PRUNE_DEPS: "1",
      BUCKET_ENDPOINT: ref(media, "ENDPOINT"),
      BUCKET_NAME: ref(media, "BUCKET"),
      BUCKET_REGION: ref(media, "REGION"),
      BUCKET_KEY_ID: ref(media, "ACCESS_KEY_ID"),
      BUCKET_SECRET: ref(media, "SECRET_ACCESS_KEY"),
      CLERK_SECRET_KEY: preserve(),
      CLERK_PUBLISHABLE_KEY: preserve(),
      CLERK_JWT_KEY: preserve(),
      KLIPY_KEY: preserve(),
    },
  });

  return project("jesterday", { resources: [db, media, web] });
});
