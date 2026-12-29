import { z } from "zod";

const isLocal = (url: string) =>
  /^(localhost|127\.0\.0\.1)$/.test(URL.parse(url)?.hostname ?? "localhost");
/** Clerk's public key holds the address of Clerk for this site and a dollar sign, so a cut one shows. */
const isPublicKey = (key: string) =>
  /^pk_(test|live)_./.test(key) &&
  Buffer.from(key.slice("pk_test_".length), "base64").toString().endsWith("$");
/** "test" or "live". */
const kindOf = (key: string | undefined) => key?.split("_")[1];

const WHAT = {
  site: "where people reach the site, such as https://example.com",
  publicKey: "the whole Publishable Key from Clerk, which begins with pk_live_ or pk_test_",
  megabytes: "a whole number from 150 up, so that at least one long video fits",
  page: "the address of a page, such as https://example.com/terms",
  secretKey: "the whole Secret Key from Clerk, which begins with sk_live_ or sk_test_",
};

/**
 * Every setting there is. An `error` ends the sentence "It should be …", which is all that someone
 * who sets up a server gets to see. docs/deploy.md explains them too.
 */
const settings = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error:
      "the address of Postgres, such as postgres://user:password@host:5432/app, with only letters and numbers in the password",
  }),
  /** For a DATABASE_URL without one. Here any sign will do, and in an address some mean something. */
  DATABASE_PASSWORD: z.string({
    error: "any long password. This makes a good one: openssl rand -hex 24",
  }),
  /** As browsers write it. Caddy gets it too, and takes even a "/" at the end for the only page there is. */
  APP_URL: z
    .string({ error: WHAT.site })
    .refine((url) => /^https?:$/.test(URL.parse(url)?.protocol ?? ""), {
      error: WHAT.site,
      abort: true,
    })
    .refine((url) => new URL(url).protocol === "https:" || isLocal(url), {
      error: "an address with https://, or browsers don’t keep people signed in",
      abort: true,
    })
    .refine((url) => isLocal(url) || !/^[\d.]+$|^\[/.test(new URL(url).hostname), {
      error:
        "an address with a domain, such as https://example.com. Clerk doesn’t work without one",
      abort: true,
    })
    .refine((url) => new URL(url).origin === url, {
      error: ({ input }) =>
        `${new URL(String(input)).origin}, with nothing after it. The site needs a domain or a subdomain of its own`,
    }),
  PUBLISH_EVERY_MS: z.coerce.number({ error: "a number" }).int().positive().default(1000),
  /** Sample people, whom anyone can sign in as. */
  LOCAL_TOOLS: z.stringbool({ error: "true or false" }).default(false),

  /** Real accounts. */
  CLERK_PUBLISHABLE_KEY: z
    .string({ error: WHAT.publicKey })
    .refine(isPublicKey, { error: WHAT.publicKey }),
  CLERK_SECRET_KEY: z
    .string({ error: WHAT.secretKey })
    .regex(/^sk_(test|live)_\w+$/, { error: WHAT.secretKey }),
  /** With it, sessions are checked without asking Clerk. */
  CLERK_JWT_KEY: z
    .string()
    .regex(/^-----BEGIN PUBLIC KEY-----[^-]+-----END PUBLIC KEY-----\s*$/, {
      error: "the whole JWKS Public Key from Clerk, with its first and last line",
    })
    .optional(),
  /** Whether X is set up at Clerk. X charges for it, so many sites do without. */
  SIGN_IN_WITH_X: z.stringbool({ error: "true or false" }).default(false),

  /** Uploads go to this folder, unless there is a bucket. */
  MEDIA_DIR: z.string().default(".data/media"),
  BUCKET_ENDPOINT: z.url({ error: "the address of the bucket’s service, without the bucket" }),
  BUCKET_NAME: z.string({ error: "the name of the bucket" }),
  BUCKET_REGION: z.string().default("auto"),
  /** For services that want the bucket's name in the path and not in front of the host. */
  BUCKET_PATH_STYLE: z.stringbool({ error: "true or false" }).default(false),
  BUCKET_KEY_ID: z.string({ error: "the id of the key to the bucket" }),
  BUCKET_SECRET: z.string({ error: "the secret of the key to the bucket" }),
  /** What one person may send in a day. Enough for two of the longest posts, full of videos. */
  UPLOAD_MB_PER_DAY: z.coerce
    .number({ error: WHAT.megabytes })
    .int({ error: WHAT.megabytes })
    .min(150, { error: WHAT.megabytes })
    .default(5000),

  /** Public by design: KLIPY only answers browsers. */
  KLIPY_KEY: z.string().optional(),

  /** Pages of whoever runs the site, which it links to. */
  TERMS_URL: z.url({ protocol: /^https?$/, error: WHAT.page }).optional(),
  PRIVACY_URL: z.url({ protocol: /^https?$/, error: WHAT.page }).optional(),
});

const PASSWORD = { DATABASE_PASSWORD: true } as const;
const SITE = { APP_URL: true } as const;
const CLERK = { CLERK_PUBLISHABLE_KEY: true, CLERK_SECRET_KEY: true } as const;
const BUCKET = {
  BUCKET_ENDPOINT: true,
  BUCKET_NAME: true,
  BUCKET_KEY_ID: true,
  BUCKET_SECRET: true,
} as const;
const everything = settings.partial({ ...PASSWORD, ...SITE, ...CLERK, ...BUCKET });
type Env = z.infer<typeof everything>;
type Given = Record<string, string | undefined>;

/** Without the sample people there have to be real ones. A bucket has all of its settings or none. */
export function readEnv(given: Given): Env {
  const has = (names: object) => Object.keys(names).some((name) => given[name]);
  const isSample = settings.shape.LOCAL_TOOLS.safeParse(given.LOCAL_TOOLS).data;
  const address = settings.shape.DATABASE_URL.safeParse(given.DATABASE_URL).data;
  const lacksPassword = address !== undefined && new URL(address).password === "";
  const result = settings
    .partial({
      ...((!lacksPassword || isSample) && PASSWORD),
      ...(isSample && SITE),
      ...(isSample && !has(CLERK) && CLERK),
      ...(!has(BUCKET) && BUCKET),
    })
    .safeParse(given);
  const problems = result.success
    ? findClashes(result.data)
    : result.error.issues.map(({ path: [name], message }) => {
        const isMissing = given[String(name)] === undefined;
        return `${String(name)} ${isMissing ? "is missing" : "isn’t right"}. It should be ${message}.`;
      });
  if (result.success && problems.length === 0) {
    if (!lacksPassword) return result.data;
    const url = new URL(result.data.DATABASE_URL);
    url.password = encodeURIComponent(result.data.DATABASE_PASSWORD ?? "");
    return { ...result.data, DATABASE_URL: url.href };
  }
  const lines = [...new Set(problems)].map((words) => `- ${words}`);
  throw new Error(
    ["These settings have to change first:", ...lines, "docs/deploy.md explains them."].join("\n"),
  );
}

function findClashes({ CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, LOCAL_TOOLS }: Env) {
  const kind = kindOf(CLERK_PUBLISHABLE_KEY);
  return [
    ...(kind === kindOf(CLERK_SECRET_KEY)
      ? []
      : ["One of the two keys from Clerk is a test key, and the other is not."]),
    ...(LOCAL_TOOLS && kind === "live"
      ? ["LOCAL_TOOLS lets anyone sign in as anyone. Turn it off where real accounts are used."]
      : []),
  ];
}

let known: Env | undefined;

/** Read on first use, so a build or a component test needs no environment. */
export function env() {
  // An empty value is how some hosts write "not set".
  return (known ??= readEnv(
    Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== "")),
  ));
}

/** For whatever starts by itself: says what is wrong, without the lines of code it was found in. */
export function envOrExit() {
  try {
    return env();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
