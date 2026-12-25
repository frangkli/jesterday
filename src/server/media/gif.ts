import type { Media } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import type { Database } from "../db.ts";
import { invalid } from "../errors.ts";
import { toMedia } from "../posts/read.ts";
import { checkUploads } from "./upload.ts";

/** Where KLIPY keeps its files. Any other site could watch who looks at a post. */
const HOSTS = new Set(["static.klipy.com", "static1.klipy.com", "static2.klipy.com"]);

function klipyUrl(address: string) {
  const url = URL.parse(address);
  const isTheirs = url?.protocol === "https:" && HOSTS.has(url.hostname);
  if (!isTheirs || url.port || url.username || url.password)
    throw invalid("That GIF isn’t from KLIPY.");
  return url.href;
}

interface NewGif {
  url: string;
  still?: string | null | undefined;
  width: number;
  height: number;
}

/** Everyone who posts a GIF gets a row of their own for it. The files stay where they are. */
export async function addGif(
  db: Database,
  viewer: string,
  { url, still, width, height }: NewGif,
): Promise<Media> {
  const file = {
    id: newId(),
    kind: "gif" as const,
    key: klipyUrl(url),
    smallKey: still ? klipyUrl(still) : null,
    width,
    height,
    seconds: null,
    color: null,
  };
  await checkUploads(db, viewer);
  await db
    .insertInto("media")
    .values({ ...file, ownerId: viewer, type: "video/mp4", bytes: 0 })
    .execute();
  return toMedia({ ...file, alt: "" });
}
