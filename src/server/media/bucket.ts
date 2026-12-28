import { AwsClient } from "aws4fetch";

import { env } from "../env.ts";
import type { Storage } from "./storage.ts";

const UPLOAD_SECONDS = 15 * 60;
const DAY_SECONDS = 86_400;

/** Files in an S3-compatible bucket. Browsers send and fetch them there themselves, with signed addresses. */
export function bucket(): Storage {
  const {
    BUCKET_ENDPOINT,
    BUCKET_NAME,
    BUCKET_REGION,
    BUCKET_PATH_STYLE,
    BUCKET_KEY_ID,
    BUCKET_SECRET,
  } = env();
  const client = new AwsClient({
    accessKeyId: BUCKET_KEY_ID!,
    secretAccessKey: BUCKET_SECRET!,
    service: "s3",
    region: BUCKET_REGION,
    retries: 3,
  });
  const addressOf = (key: string, query: Record<string, string> = {}) => {
    const url = new URL(BUCKET_ENDPOINT!);
    if (!BUCKET_PATH_STYLE) url.hostname = `${BUCKET_NAME}.${url.hostname}`;
    const place = BUCKET_PATH_STYLE ? `${BUCKET_NAME}/${key}` : key;
    // Some services have an address with a path of its own.
    url.pathname = url.pathname.replace(/\/?$/, `/${place}`);
    url.search = new URLSearchParams(query).toString();
    return url;
  };
  /** False when there is no such file. */
  const ask = async (key: string, request: RequestInit) => {
    const response = await client.fetch(addressOf(key), request);
    await response.body?.cancel();
    if (!response.ok && response.status !== 404)
      throw new Error(`The bucket answered ${response.status} to ${request.method} ${key}`);
    return response.ok;
  };

  return {
    async uploadUrl(key, type, bytes) {
      const signed = await client.sign(
        addressOf(key, { "X-Amz-Expires": String(UPLOAD_SECONDS) }),
        {
          method: "PUT",
          // Signed too, so the bucket itself refuses another size or type.
          headers: { "content-type": type, "content-length": String(bytes) },
          aws: { signQuery: true, allHeaders: true },
        },
      );
      return signed.url;
    },
    async save(key, type, body) {
      const saved = await ask(key, { method: "PUT", body, headers: { "content-type": type } });
      if (!saved) throw new Error(`There is no bucket called ${BUCKET_NAME}`);
    },
    has: (key) => ask(key, { method: "HEAD" }),
    async remove(key) {
      await ask(key, { method: "DELETE" });
    },
    async serve(key) {
      // Signed as of midnight, so the address stays the same all day and browsers can keep the file.
      const midnight = `${new Date().toISOString().slice(0, 10).replaceAll("-", "")}T000000Z`;
      const signed = await client.sign(
        addressOf(key, {
          "X-Amz-Expires": String(2 * DAY_SECONDS),
          // Without spaces, which not every service reads the same way in an address.
          "response-cache-control": "public,max-age=31536000,immutable",
        }),
        { aws: { signQuery: true, datetime: midnight } },
      );
      return new Response(null, {
        status: 302,
        headers: { location: signed.url, "cache-control": `public, max-age=${DAY_SECONDS / 2}` },
      });
    },
  };
}
