import { z } from "zod";

const Env = z
  .object({
    DATABASE_URL: z.url(),
    /** Where people reach us, such as https://example.com. Left out locally. */
    APP_URL: z.url().optional(),
    PUBLISH_EVERY_MS: z.coerce.number().int().positive().default(1000),
    /** Sample people, whom anyone can sign in as. */
    LOCAL_TOOLS: z.stringbool().default(false),

    /** Real accounts. Without both keys nobody can sign in, apart from the sample people. */
    CLERK_PUBLISHABLE_KEY: z.string().optional(),
    CLERK_SECRET_KEY: z.string().optional(),
    /** "JWKS Public Key" in Clerk's dashboard. With it, sessions are checked without asking Clerk. */
    CLERK_JWT_KEY: z.string().optional(),

    /** Uploads go to this folder, unless a bucket is set. */
    MEDIA_DIR: z.string().default(".data/media"),
    BUCKET_ENDPOINT: z.url().optional(),
    BUCKET_NAME: z.string().optional(),
    BUCKET_REGION: z.string().default("auto"),
    /** For services that want the bucket's name in the path and not in front of the host. */
    BUCKET_PATH_STYLE: z.stringbool().default(false),
    BUCKET_KEY_ID: z.string().optional(),
    BUCKET_SECRET: z.string().optional(),

    /** Public by design: KLIPY only answers browsers. */
    KLIPY_KEY: z.string().optional(),
  })
  .refine((set) => !(set.LOCAL_TOOLS && set.CLERK_PUBLISHABLE_KEY?.startsWith("pk_live_")), {
    error: "LOCAL_TOOLS lets anyone sign in as anyone. Turn it off where real accounts are used.",
  });

let parsed: z.infer<typeof Env> | undefined;

/** Read on first use, so a build or a component test needs no environment. */
export function env() {
  // An empty value is how some hosts write "not set".
  return (parsed ??= Env.parse(
    Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== "")),
  ));
}
