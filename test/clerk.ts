import { createSign, generateKeyPairSync } from "node:crypto";
import { once } from "node:events";
import http from "node:http";

/** Keys of our own, and a small server in place of Clerk's. No network. */
const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
export const CLERK_HOST = "clerk.our.example.org";

/** A session as Clerk signs it, for someone on `origin`. */
export function tokenFor(account: string, more: { azp: string; exp?: number }) {
  const now = Math.floor(Date.now() / 1000);
  // Clerk marks its session tokens with this category.
  const head = { alg: "RS256", typ: "JWT", kid: "ins_test", cat: "cl_B7d4PD111AAA" };
  const claims = {
    iss: `https://${CLERK_HOST}`,
    sub: account,
    sid: `sess_${account}`,
    v: 2,
    iat: now - 5,
    nbf: now - 10,
    exp: now + 60,
    sts: "active",
    ...more,
  };
  const body = [head, claims]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  return `${body}.${createSign("RSA-SHA256").update(body).sign(keys.privateKey, "base64url")}`;
}

export const CLERK_KEYS = {
  CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from(`${CLERK_HOST}$`).toString("base64")}`,
  CLERK_SECRET_KEY: "sk_live_test",
  CLERK_JWT_KEY: keys.publicKey,
};

/** Answers what our server asks Clerk. Give `env` to the server. */
export async function startClerk(port = 0, host = "127.0.0.1") {
  const state = { isDown: false, deleted: [] as string[] };
  const server = http.createServer((request, response) => {
    const answer = (status: number, body: unknown) =>
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const id = /^\/v1\/users\/(\w+)$/.exec(request.url ?? "")?.[1];
    if (state.isDown) answer(503, { errors: [] });
    else if (!id || state.deleted.includes(id))
      answer(404, { errors: [{ code: "resource_not_found" }] });
    else if (request.method === "DELETE") {
      state.deleted.push(id);
      answer(200, { object: "user", id, deleted: true });
    } else
      answer(200, {
        object: "user",
        id,
        username: null,
        first_name: "Ann",
        last_name: "Bee",
        has_image: true,
        image_url: "http://127.0.0.1/ann.png",
        phone_numbers: [],
        web3_wallets: [],
        primary_email_address_id: "e",
        email_addresses: [],
        external_accounts: [
          { object: "external_account", id: "x", provider: "oauth_x", username: "ann_on_x" },
        ],
      });
  });
  server.listen(port, host);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return {
    state,
    env: { ...CLERK_KEYS, CLERK_API_URL: `http://127.0.0.1:${address.port}` },
    close: () => server.close(),
  };
}

// In a container of its own, for e2e/deploy.
if (import.meta.main) await startClerk(8080, "0.0.0.0");
