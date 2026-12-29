import { bucket, defineRailway, postgres, preserve, project, ref, service } from "railway/iac";

// Nothing reads this file by itself. docs/deploy.md says how to use it, and what each setting is for.
// `preserve` leaves alone what was typed in on Railway.
export default defineRailway(() => {
  const db = postgres("postgres");
  const media = bucket("media", {
    region: "iad", // In the east of the USA. Choose before the first time: it can't be changed later.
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

  // Without a `source`, so it doesn't matter where the code comes from: `railway up` or your fork.
  const web = service("web", {
    build: { builder: "DOCKERFILE" },
    preDeploy: "node scripts/migrate.mjs",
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
      BUCKET_ENDPOINT: ref(media, "ENDPOINT"),
      BUCKET_NAME: ref(media, "BUCKET"),
      BUCKET_REGION: ref(media, "REGION"),
      BUCKET_KEY_ID: ref(media, "ACCESS_KEY_ID"),
      BUCKET_SECRET: ref(media, "SECRET_ACCESS_KEY"),
      APP_URL: preserve(),
      CLERK_PUBLISHABLE_KEY: preserve(),
      CLERK_SECRET_KEY: preserve(),
      CLERK_JWT_KEY: preserve(),
      SIGN_IN_WITH_X: preserve(),
      KLIPY_KEY: preserve(),
      UPLOAD_MB_PER_DAY: preserve(),
      TERMS_URL: preserve(),
      PRIVACY_URL: preserve(),
    },
  });

  return project("jesterday", { resources: [db, media, web] });
});
