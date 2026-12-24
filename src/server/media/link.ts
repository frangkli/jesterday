import { ORPCError } from "@orpc/server";

import type { LinkCard } from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { toJson } from "../posts/parts.ts";
import { newKey, realType } from "./file.ts";
import { readPage } from "./page.ts";
import { getPublic, type Internet, publicUrl, readUpTo } from "./public.ts";
import { removeFiles, storage } from "./storage.ts";
import { mediaUrl } from "./url.ts";

const HOUR = 3_600_000;
const KEEP = 7 * 24 * HOUR;
const LOOKUPS_PER_MINUTE = 30;
const PICTURE_TIME = 8_000;
const PICTURE_BYTES = 3_000_000;

/** The preview for a link someone is writing. */
export async function previewLink(
  db: Database,
  viewer: string,
  address: string,
  via?: Internet,
): Promise<LinkCard | null> {
  if (!publicUrl(address)) return null;
  const known = await findCard(db, address);
  if (known?.isFresh) return known.card;
  countLookup(viewer);
  return lookUp(db, address, via);
}

let queue = Promise.resolve();

/**
 * Looks at a page again because a post with it goes out. Returns at once and never fails: it happens
 * in the background, one at a time.
 */
export function refreshLink(db: Database, address: string) {
  queue = queue.then(() => refresh(db, address));
}

async function refresh(db: Database, address: string) {
  try {
    const known = await findCard(db, address);
    if (!known?.isFresh && publicUrl(address)) await lookUp(db, address);
  } catch (error) {
    console.error("[link]", error);
  }
}

async function findCard(db: Database, address: string) {
  const row = await db
    .selectFrom("linkCards")
    .select(["card", "fetchedAt"])
    .where("url", "=", address)
    .executeTakeFirst();
  if (!row) return null;
  // Without a card we may only have come at a bad time.
  const isFresh = Date.now() - row.fetchedAt.getTime() < (row.card ? KEEP : HOUR);
  return { card: row.card, isFresh };
}

let minute = 0;
let lookups = new Map<string, number>();

function countLookup(viewer: string) {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, lookups] = [now, new Map()];
  const count = (lookups.get(viewer) ?? 0) + 1;
  lookups.set(viewer, count);
  if (count > LOOKUPS_PER_MINUTE)
    throw new ORPCError("TOO_MANY_REQUESTS", {
      message: "That’s a lot of links. Try again in a minute.",
    });
}

async function lookUp(db: Database, address: string, via?: Internet) {
  const card = await makeCard(address, via);
  const old = await db.transaction().execute(async (tx) => {
    const before = await tx
      .selectFrom("linkCards")
      .select("card")
      .where("url", "=", address)
      .forUpdate()
      .executeTakeFirst();
    // A page that doesn't answer today keeps the card it had. Ask again in an hour.
    const kept = card ?? before?.card ?? null;
    const fetchedAt = new Date(Date.now() - (card || !kept ? 0 : KEEP - HOUR));
    const row = { card: kept && toJson(kept), fetchedAt };
    await tx
      .insertInto("linkCards")
      .values({ url: address, ...row })
      .onConflict((conflict) => conflict.column("url").doUpdateSet(row))
      .execute();
    return { kept, picture: card ? before?.card?.image : null };
  });
  if (old.picture) await removeFiles([old.picture.replace(mediaUrl(""), "")]);
  return old.kept;
}

/** Null when the page can't be reached or has nothing to show. Why makes no difference to anyone. */
async function makeCard(address: string, via?: Internet): Promise<LinkCard | null> {
  try {
    const page = await readPage(address, via);
    if (!page) return null;
    const key = page.image && (await copyPicture(page.image.href, via));
    if (!key && !page.description) return null;
    return {
      url: page.url.href,
      site: page.url.hostname.replace(/^www\./, ""),
      title: page.title,
      description: page.description,
      image: mediaUrl(key),
    };
  } catch {
    return null;
  }
}

/** Kept here, so the site can't change it later or see who reads the post. */
async function copyPicture(address: string, via?: Internet) {
  try {
    const answer = await getPublic(address, {
      accept: "image/avif,image/webp,image/png,image/jpeg,image/gif",
      signal: AbortSignal.timeout(PICTURE_TIME),
      ...(via ? { via } : {}),
    });
    if (!answer) return null;
    const bytes = await readUpTo(answer, PICTURE_BYTES + 1);
    const type = realType(bytes);
    if (!type?.startsWith("image/") || bytes.length > PICTURE_BYTES) return null;
    const key = newKey(type);
    await storage().save(key, type, bytes);
    return key;
  } catch {
    return null;
  }
}
