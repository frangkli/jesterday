import { lookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

import { env } from "../env.ts";

const MAX_ADDRESS = 2048;
const MAX_REDIRECTS = 4;

/** https://www.iana.org/assignments/iana-ipv4-special-registry and its IPv6 counterpart. */
const reserved = new BlockList();
for (const range of `0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24
  192.0.2.0/24 192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/3`.split(
  /\s+/,
)) {
  const [network, prefix] = range.split("/");
  reserved.addSubnet(network!, Number(prefix), "ipv4");
}
// Teredo and other special uses, documentation, and 6to4, which can carry a private IPv4 address.
for (const [network, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  reserved.addSubnet(network, prefix, "ipv6");
const global = new BlockList();
global.addSubnet("2000::", 3, "ipv6");

/** Whether an address is on the public internet, and not on our own machine or network. */
export function isPublic(address: string) {
  if (isIP(address) === 4) return !reserved.check(address, "ipv4");
  return global.check(address, "ipv6") && !reserved.check(address, "ipv6");
}

/** What tests replace with a small server of their own. */
export interface Internet {
  lookup(
    host: string,
    done: (error: NodeJS.ErrnoException | null, found: LookupAddress[]) => void,
  ): void;
  isPublic(address: string): boolean;
  port?: number;
  /** How many milliseconds a page may take. */
  patience?: number;
}
const internet: Internet = {
  lookup: (host, done) =>
    lookup(host, { all: true }, (error, found) => done(error, error ? [] : found)),
  isPublic,
};

/** The address if a stranger may point us at it: a named site on the usual ports, and not our own. */
export function publicUrl(address: string, base?: string): URL | null {
  // Postgres refuses a zero character, and a longer key.
  const isUsable = !address.includes("\0") && Buffer.byteLength(address) <= MAX_ADDRESS;
  const url = isUsable ? URL.parse(address, base) : null;
  if (!url || !/^https?:$/.test(url.protocol)) return null;
  if (url.username || url.password || url.port) return null;
  // The parser has already turned 127.1, 0x7f000001 and 2130706433 into 127.0.0.1.
  const host = url.hostname.replace(/\.$/, "");
  if (!host.includes(".") || host.startsWith("[") || isIP(host)) return null;
  const { APP_URL } = env();
  return APP_URL && host === new URL(APP_URL).hostname ? null : url;
}

export interface PublicAnswer {
  url: URL;
  response: http.IncomingMessage;
}

/**
 * Fetches something from an address a stranger gave us. Null when it isn't there or may not be
 * asked for. Every redirect is checked again. Throws when the site fails or `signal` runs out.
 */
export async function getPublic(
  address: string,
  { accept, signal, via = internet }: { accept: string; signal: AbortSignal; via?: Internet },
): Promise<PublicAnswer | null> {
  let url = publicUrl(address);
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    const response = await request(url, { accept, signal, via });
    if (response.statusCode === 200) return { url, response };
    response.destroy();
    const { location } = response.headers;
    if (![301, 302, 303, 307, 308].includes(response.statusCode ?? 0) || !location) return null;
    url = publicUrl(location, url.href);
  }
  return null;
}

function request(
  url: URL,
  { accept, signal, via }: { accept: string; signal: AbortSignal; via: Internet },
) {
  // Connects only to what was checked. Looking the name up twice could give two different answers.
  const resolve: LookupFunction = (host, _options, done) =>
    via.lookup(host, (error, found) => {
      const safe = found.length > 0 && found.every(({ address }) => via.isPublic(address));
      done(error ?? (safe ? null : new Error(`${host} is not on the public internet`)), found);
    });
  return new Promise<http.IncomingMessage>((resolved, reject) => {
    (url.protocol === "https:" ? https : http)
      .get(url, {
        ...(via.port ? { port: via.port } : {}),
        agent: false,
        lookup: resolve,
        signal,
        headers: {
          accept,
          "accept-language": "en",
          // Nothing packed: a small answer could unpack to a huge one.
          "accept-encoding": "identity",
          "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
        },
      })
      .on("response", resolved)
      .on("error", reject);
  });
}

/** Reads at most `max` bytes, or until `stop` appears, and hangs up. */
export async function readUpTo({ response }: PublicAnswer, max: number, stop?: RegExp) {
  const chunks: Buffer[] = [];
  let length = 0;
  let end = "";
  for await (const chunk of response as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    length += chunk.length;
    if (length >= max) break;
    if (!stop) continue;
    // Keeps a few letters, in case it falls between two chunks.
    const text = end + chunk.toString("latin1");
    if (stop.test(text)) break;
    end = text.slice(-16);
  }
  return Buffer.concat(chunks).subarray(0, max);
}
