import { mkdir, readFile, writeFile } from "node:fs/promises";

import type { BrowserContext, Request } from "@playwright/test";

import { newId as makeId } from "../src/shared/id.ts";
import { CLERK_HOST, tokenFor } from "../test/clerk.ts";

/**
 * What Clerk's address serves to browsers: a file of its public package. Fetched once and kept with
 * the installed packages. As a dependency it would bring fifty others.
 */
async function clerkJs(file: string) {
  const [version, folder] = ["6.50.6", "node_modules/.cache/clerk-js"];
  const kept = `${folder}/${version}-${file}`;
  try {
    return await readFile(kept);
  } catch {
    const answer = await fetch(
      `https://cdn.jsdelivr.net/npm/@clerk/clerk-js@${version}/dist/${file}`,
    );
    if (!answer.ok) throw new Error(`Clerk’s ${file} got ${answer.status}`);
    const code = Buffer.from(await answer.arrayBuffer());
    await mkdir(folder, { recursive: true });
    await writeFile(kept, code);
    return code;
  }
}

const X = "https://x.our.example.org/allow";
export const RIGHT_CODE = "424242";

interface Verification {
  status: "unverified" | "verified" | "transferable" | "failed" | "expired";
  strategy: string;
  attempts?: number;
  error?: { code: string; message: string; meta?: object };
  external_verification_redirect_url?: string;
}

interface Attempt {
  id: string;
  status: string;
  email: string | null;
  verification: Verification | null;
  /** For a sign-up through X: that part is done. */
  external?: Verification;
  session?: string;
  callback?: string;
}

interface Refusal {
  status: number;
  code: string;
  meta: object;
}
/** For an answer that is not what was asked for. */
class Refused extends Error {
  refusal: Refusal;
  constructor(status: number, code: string, meta: object = {}) {
    super(code);
    this.refusal = { status, code, meta };
  }
}

const verificationJson = (verification: Verification | null | undefined) =>
  verification && {
    object: "verification",
    attempts: 0,
    // Ten minutes, like Clerk's own.
    expire_at: Date.now() + 600_000,
    error: null,
    external_verification_redirect_url: null,
    ...verification,
  };

/**
 * Answers the browser in place of Clerk, for the few things the sign-in page asks. Clerk's own code
 * runs in the page, so what is tested is how we use it. What Clerk's server does is our reading of
 * its documentation and of that code.
 */
export async function standInForClerk(context: BrowserContext, origin: string) {
  const state = {
    /** Addresses that have an account, and the account of whoever signs in with X. */
    accounts: new Map<string, string>(),
    x: { account: null as string | null, email: "ann@example.com" as string | null },
    /** What is refused next, as Clerk would say it. */
    refuse: new Map<string, Refused>(),
    isBlocked: false,
    codesSent: 0,
    account: null as string | null,
    signIn: null as Attempt | null,
    signUp: null as Attempt | null,
  };
  const newId = (kind: string) => `${kind}_${makeId()}`;

  const signInJson = ({ id, status, email, verification, session }: Attempt) => ({
    object: "sign_in",
    id,
    status,
    identifier: email,
    supported_identifiers: ["email_address"],
    supported_first_factors: email
      ? [{ strategy: "email_code", email_address_id: "idn_1", safe_identifier: email }]
      : [],
    supported_second_factors: null,
    first_factor_verification: verificationJson(verification),
    second_factor_verification: null,
    user_data: null,
    created_session_id: session ?? null,
  });
  const signUpJson = ({ id, status, email, verification, external, session }: Attempt) => ({
    object: "sign_up",
    id,
    status,
    required_fields: ["email_address"],
    optional_fields: [],
    missing_fields: email ? [] : ["email_address"],
    unverified_fields: email && verification?.status !== "verified" ? ["email_address"] : [],
    email_address: email,
    verifications: {
      email_address: verification && {
        ...verificationJson(verification),
        next_action: "needs_attempt",
        supported_strategies: ["email_code"],
      },
      external_account: verificationJson(external),
      phone_number: null,
      web3_wallet: null,
    },
    created_session_id: session ?? null,
    created_user_id: session ? state.account : null,
    abandon_at: Date.now() + 86_400_000,
  });
  const sessionJson = (account: string) => {
    const user = {
      object: "user",
      id: account,
      first_name: "Ann",
      last_name: "Bee",
      email_addresses: [],
      phone_numbers: [],
      web3_wallets: [],
      external_accounts: [],
      created_at: Date.now(),
      updated_at: Date.now(),
    };
    return {
      object: "session",
      id: `sess_${account}`,
      status: "active",
      expire_at: Date.now() + 6e8,
      abandon_at: Date.now() + 6e8,
      last_active_at: Date.now(),
      last_active_token: { object: "token", jwt: tokenFor(account, { azp: origin }) },
      last_active_organization_id: null,
      actor: null,
      user,
      public_user_data: { user_id: account, identifier: "", image_url: "", has_image: false },
      created_at: Date.now(),
      updated_at: Date.now(),
    };
  };
  const clientJson = () => ({
    object: "client",
    id: "client_1",
    sessions: state.account ? [sessionJson(state.account)] : [],
    sign_in: state.signIn && signInJson(state.signIn),
    sign_up: state.signUp && signUpJson(state.signUp),
    last_active_session_id: state.account && `sess_${state.account}`,
    captcha_bypass: false,
    cookie_expires_at: null,
    created_at: Date.now(),
    updated_at: Date.now(),
  });

  /** Clerk's server sets this one for the whole domain. Ours reads it to know there is a session. */
  const setSince = (time: number) =>
    context.addCookies([{ name: "__client_uat", value: String(time), url: origin }]);

  async function complete(attempt: Attempt, account: string) {
    state.account = account;
    attempt.status = "complete";
    attempt.session = `sess_${account}`;
    await setSince(Math.floor(Date.now() / 1000) - 5);
    return attempt;
  }

  /** What an attempt at a code leads to. Wrong ones count. */
  function checkCode(attempt: Attempt, code: string | null) {
    const verification = attempt.verification!;
    if (code !== RIGHT_CODE) {
      verification.attempts = (verification.attempts ?? 0) + 1;
      throw new Refused(422, "form_code_incorrect");
    }
    verification.status = "verified";
  }

  async function answer(path: string, method: string, body: URLSearchParams) {
    const [, what = "", , action = ""] =
      /^\/v1\/client\/(\w+)(?:\/(\w+))?(?:\/(\w+))?$/.exec(path) ?? [];
    const refusal = state.refuse.get(action || what);
    if (refusal) {
      state.refuse.delete(action || what);
      throw refusal;
    }
    if (what === "sessions" && method === "DELETE") {
      state.account = null;
      await setSince(0);
      return clientJson();
    }
    if (what === "sessions" && action === "tokens")
      return { object: "token", jwt: tokenFor(state.account!, { azp: origin }) };
    if (what === "sessions") return sessionJson(state.account!);

    if (what === "sign_ins" && !action) {
      const email = body.get("identifier");
      const verification: Verification | null =
        body.get("strategy") === "oauth_x"
          ? { status: "unverified", strategy: "oauth_x", external_verification_redirect_url: X }
          : null;
      state.signIn = {
        id: newId("sia"),
        status: email ? "needs_first_factor" : "needs_identifier",
        email,
        verification,
        callback: body.get("redirect_url") ?? "",
      };
      return signInJson(state.signIn);
    }
    if (what === "sign_ins") {
      const attempt = state.signIn!;
      if (action === "prepare_first_factor") {
        state.codesSent++;
        attempt.verification = { status: "unverified", strategy: "email_code" };
      } else {
        checkCode(attempt, body.get("code"));
        const account = state.accounts.get(attempt.email!);
        if (!account) throw new Refused(422, "sign_up_if_missing_transfer");
        await complete(attempt, account);
      }
      return signInJson(attempt);
    }
    if (what === "sign_ups" && method === "POST" && !action) {
      const before = state.signIn;
      const attempt: Attempt = {
        id: newId("sua"),
        status: "missing_requirements",
        email: before?.email ?? null,
        verification: before?.email ? { status: "verified", strategy: "email_code" } : null,
      };
      if (before?.verification?.strategy === "oauth_x") {
        attempt.external = { status: "verified", strategy: "oauth_x" };
        attempt.email = state.x.email;
        attempt.verification = state.x.email
          ? { status: "verified", strategy: "from_oauth_x" }
          : null;
      }
      state.signUp = attempt;
      if (attempt.email) await complete(attempt, newId("user"));
      return signUpJson(attempt);
    }
    if (what === "sign_ups") {
      const attempt = state.signUp!;
      if (action === "prepare_verification") {
        state.codesSent++;
        attempt.verification = { status: "unverified", strategy: "email_code" };
      } else if (action === "attempt_verification") {
        checkCode(attempt, body.get("code"));
        await complete(attempt, newId("user"));
      } else attempt.email = body.get("email_address");
      return signUpJson(attempt);
    }
    return clientJson();
  }

  const headersFor = (request: Request) => ({
    "access-control-allow-origin": request.headers()["origin"] ?? origin,
    "access-control-allow-credentials": "true",
  });

  await context.route(`https://${CLERK_HOST}/**`, async (route, request) => {
    if (state.isBlocked) return route.abort();
    const url = new URL(request.url());
    const headers = headersFor(request);
    const file = /^\/npm\/@clerk\/clerk-js@[\w.-]+\/dist\/(.+)$/.exec(url.pathname)?.[1];
    if (file) {
      return route.fulfill({
        headers,
        contentType: "text/javascript",
        body: await clerkJs(file),
      });
    }
    // The part that draws Clerk's own dialogs. None of them comes up here.
    if (url.pathname.startsWith("/npm/@clerk/ui@"))
      return route.fulfill({
        headers,
        contentType: "text/javascript",
        body: "window.__internal_ClerkUICtor = class { async ensureMounted() { return { updateProps() {} }; } };",
      });
    const method = url.searchParams.get("_method") ?? request.method();
    const body = new URLSearchParams(request.postData() ?? "");
    try {
      const response =
        url.pathname === "/v1/environment"
          ? {
              object: "environment",
              auth_config: { object: "auth_config", single_session_mode: true },
              display_config: {
                object: "display_config",
                instance_environment_type: "production",
                captcha_public_key: null,
              },
              user_settings: { attributes: {}, social: {}, sign_up: {} },
              organization_settings: { enabled: false },
              maintenance_mode: false,
            }
          : await answer(url.pathname, method, body);
      return await route.fulfill({ headers, json: { response, client: clientJson() } });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      const { status, code, meta } = error.refusal;
      return route.fulfill({
        status,
        headers,
        json: {
          errors: [{ code, message: code, long_message: code, meta }],
          meta: { client: clientJson() },
        },
      });
    }
  });

  // Someone left, and then another tab wrote its cookie once more. Our server leads such people to
  // Clerk, which puts their cookies right and sends them back. Playwright can't answer what a redirect
  // leads to, so here that happens on the way there.
  const isPage = ({ href, pathname }: URL) =>
    href.startsWith(origin) && !/^\/(api|assets|media)\//.test(pathname);
  await context.route(isPage, async (route, request) => {
    const isLeftOver = ({ name }: { name: string }) => name.startsWith("__session");
    if (state.account || !(await context.cookies(origin)).some(isLeftOver)) return route.continue();
    await context.clearCookies({ name: /^__session/ });
    return route.fulfill({ status: 307, headers: { location: request.url() } });
  });

  // X's own page, and Clerk's address that it leads back to.
  await context.route(`${X}**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<a href="${X}/yes">Allow</a> <a href="${X}/no">Cancel</a>`,
    }),
  );
  await context.route(`${X}/*`, async (route, request) => {
    const attempt = state.signIn!;
    if (request.url().endsWith("/no"))
      attempt.verification = {
        status: "failed",
        strategy: "oauth_x",
        error: { code: "oauth_access_denied", message: "Access denied to X account" },
      };
    else if (state.x.account) await complete(attempt, state.x.account);
    else attempt.verification = { status: "transferable", strategy: "oauth_x" };
    await route.fulfill({ status: 302, headers: { location: attempt.callback! } });
  });

  return {
    state,
    /** The next time the page asks for this, Clerk refuses it. */
    refuseNext: (action: string, code: string, status = 422, meta = {}) =>
      state.refuse.set(action, new Refused(status, code, meta)),
  };
}
