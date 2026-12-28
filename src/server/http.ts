import { Duplex } from "node:stream";
import { constants, createBrotliCompress, createGzip, createZstdCompress } from "node:zlib";

import { env } from "./env.ts";

/**
 * Whether the page of another site sent this. Browsers leave out Sec-Fetch-Site on plain http, and
 * then Origin has to do.
 */
export function fromElsewhere({ headers }: Request) {
  const site = headers.get("sec-fetch-site");
  const origin = headers.get("origin");
  return site
    ? site !== "same-origin"
    : origin !== null && (!URL.canParse(origin) || new URL(origin).host !== headers.get("host"));
}

/** The best first. Each passes on at once what it is given, so a page still comes in as it is written. */
const ENCODERS = {
  zstd: () => createZstdCompress({ flush: constants.ZSTD_e_flush }),
  br: () =>
    createBrotliCompress({
      flush: constants.BROTLI_OPERATION_FLUSH,
      // More would take twice as long and save a few percent.
      params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
    }),
  gzip: () => createGzip({ flush: constants.Z_SYNC_FLUSH }),
};

const YEAR_SECONDS = 31_536_000;

/**
 * What every answer gets on its way out. Pages and data are sent smaller: photos are small already.
 * All headers are ours, because not everything that can stand in front of us adds any.
 */
export function finish(request: Request, response: Response) {
  // The server has a kind of response of its own, which takes other headers once the body is read.
  const { body, headers } = response;
  const type = headers.get("content-type") ?? "";
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  // Browsers go straight to https from then on. Not on localhost, where other things run on http.
  if (/^https:\/\/(?!localhost\b)/.test(env().APP_URL ?? ""))
    headers.set("strict-transport-security", `max-age=${YEAR_SECONDS}`);
  // It may be someone's waiting posts. A page may stay in their browser's memory for the Back button.
  if (!headers.has("cache-control"))
    headers.set(
      "cache-control",
      `private, ${type.startsWith("text/html") ? "no-cache" : "no-store"}`,
    );
  if (!body || !/^(text\/html|application\/json)\b/.test(type)) return response;
  headers.append("vary", "accept-encoding");
  const accepted = request.headers.get("accept-encoding")?.split(/[\s,;]+/) ?? [];
  const encoding = (["zstd", "br", "gzip"] as const).find((name) => accepted.includes(name));
  if (!encoding) return response;
  headers.set("content-encoding", encoding);
  headers.delete("content-length");
  // The types of browsers and of Node each have a stream of their own.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const encoder = Duplex.toWeb(ENCODERS[encoding]()) as ReadableWritablePair<Uint8Array>;
  return new Response(body.pipeThrough(encoder), response);
}
