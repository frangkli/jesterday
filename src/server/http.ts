import { Duplex } from "node:stream";
import { constants, createBrotliCompress, createGzip, createZstdCompress } from "node:zlib";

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

/** What every answer gets on its way out. Pages and data are sent smaller: photos are small already. */
export function finish(request: Request, response: Response) {
  const { headers, body } = response;
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  if (!body || !/^(text\/html|application\/json)\b/.test(headers.get("content-type") ?? ""))
    return response;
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
