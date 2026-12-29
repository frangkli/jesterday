import pg from "pg";
import { expect, test } from "vite-plus/test";

import { readEnv } from "./env.ts";

const publicKey = (kind: string, host = "clerk.our.example.org$") =>
  `pk_${kind}_${Buffer.from(host).toString("base64")}`;
const GOOD = {
  DATABASE_URL: "postgres://postgres:secret@postgres:5432/app",
  APP_URL: "https://our.example.org",
  CLERK_PUBLISHABLE_KEY: publicKey("live"),
  CLERK_SECRET_KEY: "sk_live_abc",
};
const LOCAL = { DATABASE_URL: GOOD.DATABASE_URL, LOCAL_TOOLS: "true" };

/** The names of the settings that something is said about. */
function complaintsAbout(given: Record<string, string | undefined>) {
  try {
    readEnv(given);
    return [];
  } catch (error) {
    return String(error)
      .split("\n")
      .flatMap((line) => /^- (\w+)/.exec(line)?.[1] ?? []);
  }
}

test("a real site needs an address and accounts, and a developer only a database", () => {
  expect(readEnv(GOOD)).toMatchObject({ ...GOOD, LOCAL_TOOLS: false, MEDIA_DIR: ".data/media" });
  expect(complaintsAbout({})).toEqual([
    "DATABASE_URL",
    "APP_URL",
    "CLERK_PUBLISHABLE_KEY",
    "CLERK_SECRET_KEY",
  ]);
  expect(complaintsAbout(LOCAL)).toEqual([]);
});

test("says everything that is wrong at once, in words", () => {
  const given = { ...GOOD, APP_URL: "example.com", CLERK_SECRET_KEY: undefined };
  expect(() => readEnv(given)).toThrow(
    `These settings have to change first:
- APP_URL isn’t right. It should be where people reach the site, such as https://example.com.
- CLERK_SECRET_KEY is missing. It should be the whole Secret Key from Clerk, which begins with sk_live_ or sk_test_.
docs/deploy.md explains them.`,
  );
});

test.each([
  ["a database that isn’t Postgres", { DATABASE_URL: "mysql://root@db/app" }, "DATABASE_URL"],
  ["an address that browsers don’t trust", { APP_URL: "http://example.com" }, "APP_URL"],
  ["the number of a server", { APP_URL: "https://203.0.113.5" }, "APP_URL"],
  ["the longer kind of number", { APP_URL: "https://[2001:db8::1]:3000" }, "APP_URL"],
  ["an address inside another site", { APP_URL: "https://example.com/social" }, "APP_URL"],
  ["what Caddy would take for one page", { APP_URL: "https://example.com/" }, "APP_URL"],
  [
    "a public key that was cut off",
    { CLERK_PUBLISHABLE_KEY: publicKey("live", "clerk.o") },
    "CLERK_PUBLISHABLE_KEY",
  ],
  [
    "the two keys the wrong way round",
    { CLERK_SECRET_KEY: GOOD.CLERK_PUBLISHABLE_KEY },
    "CLERK_SECRET_KEY",
  ],
  [
    "only the first line of a key",
    { CLERK_JWT_KEY: "-----BEGIN PUBLIC KEY-----" },
    "CLERK_JWT_KEY",
  ],
  ["less than one video a day", { UPLOAD_MB_PER_DAY: "50" }, "UPLOAD_MB_PER_DAY"],
  ["a page without its site", { TERMS_URL: "/terms" }, "TERMS_URL"],
  ["a test key with a real one", { CLERK_PUBLISHABLE_KEY: publicKey("test") }, "One"],
  ["sample people beside real ones", { LOCAL_TOOLS: "true" }, "LOCAL_TOOLS"],
])("refuses %s", (_what, change, name) => {
  expect(complaintsAbout({ ...GOOD, ...change })).toEqual([name]);
});

test("a password for the database can have any sign", () => {
  const given = { ...GOOD, DATABASE_URL: "postgres://site@postgres/app" };
  expect(complaintsAbout(given)).toEqual(["DATABASE_PASSWORD"]);
  const password = "p@ss/w#rd %41:?$é";
  const { DATABASE_URL } = readEnv({ ...given, DATABASE_PASSWORD: password });
  expect(new pg.Client(DATABASE_URL)).toMatchObject({ user: "site", password, host: "postgres" });
});

test("half a bucket is no bucket", () => {
  expect(complaintsAbout({ ...GOOD, BUCKET_NAME: "media" })).toEqual([
    "BUCKET_ENDPOINT",
    "BUCKET_KEY_ID",
    "BUCKET_SECRET",
  ]);
});
