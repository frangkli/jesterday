import { z } from "zod";

import { env, envOrExit } from "#/server/env.ts";
import { newKey } from "#/server/media/file.ts";
import { storage } from "#/server/media/storage.ts";

const PATIENCE = 10_000;
/** The smallest picture there is. */
const PICTURE = Buffer.from("R0lGODlhAQABAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");

/** What we look at in the settings that Clerk gives to every browser. */
const Settings = z.object({
  user_settings: z.object({
    attributes: z.record(
      z.string(),
      z.object({
        required: z.boolean(),
        first_factors: z.array(z.string()),
        verifications: z.array(z.string()),
      }),
    ),
    social: z.record(z.string(), z.object({ enabled: z.boolean() })),
  }),
});
const Domains = z.object({ data: z.array(z.object({ frontend_api_url: z.string() })) });

/**
 * Looks at what the server can't know when it starts, because it is set up elsewhere: the domain,
 * Clerk and the bucket. Says of each whether it works, and if not, what to do.
 */
export async function check(ask = fetch) {
  const {
    APP_URL = "",
    CLERK_PUBLISHABLE_KEY = "",
    CLERK_SECRET_KEY = "",
    SIGN_IN_WITH_X: showsX,
  } = env();
  const clerk = Buffer.from(CLERK_PUBLISHABLE_KEY.slice("pk_test_".length), "base64")
    .toString()
    .replace("$", "");
  const get = (url: string | URL, more: RequestInit = {}) =>
    ask(url, { signal: AbortSignal.timeout(PATIENCE), ...more });

  async function site() {
    const answer = await get(new URL("/health", APP_URL));
    const words = await answer.text();
    if (!answer.ok || !words.startsWith("ok"))
      return ["Something answers, but it isn’t this site, or posts are not going out."];
    return words === "ok" ? [] : ["Some posts are late. The log says which and why."];
  }

  async function keys() {
    const api = process.env.CLERK_API_URL ?? "https://api.clerk.com";
    const answer = await get(`${api}/v1/domains`, {
      headers: { authorization: `Bearer ${CLERK_SECRET_KEY}` },
    });
    if (answer.status === 401) return ["Clerk doesn’t know CLERK_SECRET_KEY. Copy it again."];
    const { data } = Domains.parse(await answer.json());
    return data.some(({ frontend_api_url: url }) => URL.parse(url)?.hostname === clerk)
      ? []
      : ["The two keys belong to different applications at Clerk. Copy both from the same one."];
  }

  async function signIn() {
    const answer = await get(`https://${clerk}/v1/environment`);
    const { attributes, social } = Settings.parse(await answer.json()).user_settings;
    const { email_address: email, ...others } = attributes;
    const required = Object.keys(others).filter((name) => others[name]?.required);
    const hasX = social.oauth_x?.enabled ?? false;
    return [
      ...(email?.verifications.includes("email_code")
        ? []
        : ["Turn on “Verify at sign-up”, with an “Email verification code”."]),
      ...(email?.first_factors.includes("email_code")
        ? []
        : ["Turn on “Sign-in with email”, with an “Email verification code”."]),
      ...required.map(
        (name) =>
          `Clerk wants a ${name.replaceAll("_", " ")}, which our page doesn’t ask for. Turn it off.`,
      ),
      ...(showsX && !hasX
        ? ["“Continue with X” leads nowhere. Add X at Clerk, or set SIGN_IN_WITH_X to false."]
        : []),
      ...(hasX && !showsX
        ? ["X is set up at Clerk, but there is no button for it. Set SIGN_IN_WITH_X to true."]
        : []),
    ];
  }

  async function uploads() {
    const key = newKey("image/gif");
    const origin = new URL(APP_URL).origin;
    try {
      // The way a browser does it, from the address of the site.
      const address = new URL(await storage().uploadUrl(key, "image/gif", PICTURE.length), APP_URL);
      const sent = await get(address, {
        method: "PUT",
        body: PICTURE,
        headers: { "content-type": "image/gif", origin },
      });
      if (!sent.ok) return [`A picture was refused with status ${sent.status}.`];
      const allowed = sent.headers.get("access-control-allow-origin");
      if (address.origin !== origin && allowed !== "*" && allowed !== origin)
        return [`The bucket has to allow PUT and GET from ${origin} in its CORS rules.`];
      const seen = await get(new URL(`/media/${key}`, APP_URL));
      return seen.ok ? [] : [`A picture arrived but can’t be seen: status ${seen.status}.`];
    } finally {
      await storage().remove(key);
    }
  }

  const results = [];
  for (const [what, look, hint] of [
    [`The site at ${APP_URL}`, site, "Does the domain point here, and are ports 80 and 443 open?"],
    ["The keys from Clerk", keys, "Can this server reach the internet?"],
    [
      `Sign-in, from ${clerk}`,
      signIn,
      "Add the DNS records from Clerk’s page “Domains”. Then press “Deploy certificates” on its home page.",
    ],
    ["Photos and videos", uploads, "Does what comes before this work?"],
  ] as const) {
    const problems = await look().catch((error: unknown) => [`${reasonOf(error)}. ${hint}`]);
    results.push({ what, problems });
  }
  return results;
}

/** Node hides why a request failed one level down, or two. */
function reasonOf(error: unknown): string {
  if (error instanceof z.ZodError) return "It gave an answer that we don’t know";
  if (!(error instanceof Error)) return String(error);
  const inner = error instanceof AggregateError ? error.errors[0] : error.cause;
  return inner ? reasonOf(inner) : error.message;
}

if (import.meta.main) {
  envOrExit();
  // deploy/up.sh wants to know that much before it starts anything.
  const results = process.argv.includes("settings") ? [] : await check();
  for (const { what, problems } of results) {
    console.log(`${problems.length === 0 ? "Works" : "WRONG"}  ${what}`);
    for (const problem of problems) {
      console.log(`       ${problem}`);
      process.exitCode = 1;
    }
  }
}
