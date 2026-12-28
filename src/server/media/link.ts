import { ORPCError } from "@orpc/server";
import { sql } from "kysely";

import type { LinkCard } from "#/shared/contract.ts";

import { type Database, transact } from "../db.ts";
import { logFailure } from "../errors.ts";
import { cardKey, toJson } from "../posts/parts.ts";
import { readPage } from "./page.ts";
import { copyPicture } from "./picture.ts";
import { type Internet, publicUrl } from "./public.ts";
import { removeFiles } from "./storage.ts";
import { mediaUrl } from "./url.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const KEEP = 7 * DAY;

/** The preview for a link someone is writing. */
export async function previewLink(
  db: Database,
  viewer: string,
  address: string,
  via?: Internet,
): Promise<LinkCard | null> {
  if (!publicUrl(address)) return null;
  const own = cardKey(viewer, address);
  const known = await findCards(db, address, own);
  const fresh = known.filter(({ isFresh }) => isFresh);
  if (fresh.length > 0) return pickCard(fresh);
  countLookup(viewer);
  return (await lookUp(db, own, address, via)) ?? pickCard(known);
}

const pickCard = (known: { card: LinkCard | null }[]) =>
  known.find(({ card }) => card !== null)?.card ?? null;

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
    const [known] = await findCards(db, address);
    if (!known?.isFresh && publicUrl(address)) await lookUp(db, address, address);
  } catch (error) {
    logFailure("[link]", error);
  }
}

async function findCards(db: Database, ...keys: string[]) {
  const rows = await db
    .selectFrom("linkCards")
    .select(["card", "fetchedAt"])
    .where("url", "in", keys)
    .execute();
  return rows.map(({ card, fetchedAt }) => ({
    card,
    // Without a card we may only have come at a bad time.
    isFresh: Date.now() - fetchedAt.getTime() < (card ? KEEP : HOUR),
  }));
}

/** How many new previews each person asked for, in this minute and on this day. */
const lookups = [
  { every: 60_000, most: 30, again: "in a minute", number: 0, by: new Map<string, number>() },
  { every: DAY, most: 200, again: "tomorrow", number: 0, by: new Map<string, number>() },
];

function countLookup(viewer: string) {
  for (const lookup of lookups) {
    const { every, most, again, by } = lookup;
    const number = Math.floor(Date.now() / every);
    if (number !== lookup.number) by.clear();
    lookup.number = number;
    const count = (by.get(viewer) ?? 0) + 1;
    by.set(viewer, count);
    if (count > most)
      throw new ORPCError("TOO_MANY_REQUESTS", {
        message: `That’s a lot of links. Try again ${again}.`,
      });
  }
}

/** Asks the page, and keeps what it says under `key`. */
async function lookUp(db: Database, key: string, address: string, via?: Internet) {
  const card = await makeCard(address, via);
  const old = await transact(db, async (tx) => {
    const before = await tx
      .selectFrom("linkCards")
      .select("card")
      .where("url", "=", key)
      .forUpdate()
      .executeTakeFirst();
    // A page that doesn't answer today keeps the card it had. Ask again in an hour.
    const kept = card ?? before?.card ?? null;
    const fetchedAt = new Date(Date.now() - (card || !kept ? 0 : KEEP - HOUR));
    const row = { card: kept && toJson(kept), fetchedAt };
    await tx
      .insertInto("linkCards")
      .values({ url: key, ...row })
      .onConflict((conflict) => conflict.column("url").doUpdateSet(row))
      .execute();
    return { kept, picture: card ? before?.card?.image : null };
  });
  if (old.picture) await removeFiles([keyOf(old.picture)]);
  return old.kept;
}

const keyOf = (picture: string) => picture.replace(mediaUrl(""), "");

const BATCH = 100;

/**
 * Deletes cards that no post shows, after a week. Every address that someone wrote and took out
 * again left one. A draft gets its card back when it is opened.
 */
export async function removeUnusedCards(db: Database) {
  let found: number;
  do {
    found = await transact(db, async (tx) => {
      const { rows } = await sql<{ url: string; picture: string | null }>`
        -- What a writer had is no longer shown once there is a card for everyone.
        SELECT url, card ->> 'image' AS picture
        FROM link_cards, substring(url FROM '[^ ]+$') AS address
        WHERE fetched_at < now() - interval '7 days' AND NOT EXISTS (
          SELECT FROM posts
          WHERE jsonb_path_query_array(parts, '$[*].link') ? address
            AND jsonb_path_exists(parts, '$[*].link ? (@ != null)')
            AND CASE url WHEN address THEN published_at IS NOT NULL
              ELSE url = author_id || ' ' || address AND (published_at IS NULL OR NOT EXISTS (
                SELECT FROM link_cards shared WHERE shared.url = address AND shared.card IS NOT NULL
              )) END
        )
        LIMIT ${BATCH} FOR UPDATE OF link_cards SKIP LOCKED
      `.execute(tx);
      if (rows.length === 0) return 0;
      // Files first: when that fails, the rows are still there for the next try.
      await removeFiles(rows.flatMap(({ picture }) => (picture ? keyOf(picture) : [])));
      await tx
        .deleteFrom("linkCards")
        .where(
          "url",
          "in",
          rows.map(({ url }) => url),
        )
        .execute();
      return rows.length;
    });
  } while (found === BATCH);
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
