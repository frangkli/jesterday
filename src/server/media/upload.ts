import { ORPCError } from "@orpc/server";
import { sql } from "kysely";

import type { Media } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { LIMITS } from "#/shared/limits.ts";

import { type Database, transact } from "../db.ts";
import { invalid } from "../errors.ts";
import { toMedia } from "../posts/read.ts";
import { type FileType, isFileType, newKey } from "./file.ts";
import { removeFiles, storage } from "./storage.ts";

/** Enough for two of the longest posts, full of photos. */
const UPLOADS_PER_HOUR = 2 * LIMITS.partsPerPost * LIMITS.mediaPerPart;
const KINDS: Record<Media["kind"], { types: FileType[]; bytes: number }> = {
  image: {
    types: ["image/jpeg", "image/png", "image/webp", "image/avif"],
    bytes: LIMITS.imageBytes,
  },
  gif: { types: ["image/gif", "video/mp4"], bytes: LIMITS.gifBytes },
  video: { types: ["video/mp4"], bytes: LIMITS.videoBytes },
};

interface NewUpload {
  kind: Media["kind"];
  type: string;
  bytes: number;
  width: number;
  height: number;
  seconds?: number | null | undefined;
  color?: string | null | undefined;
  smallBytes?: number | undefined;
  smallType?: string | undefined;
}

/** Fails for someone who adds one file after the other. */
export async function checkPace(db: Database, viewer: string) {
  const { recent } = await db
    .selectFrom("media")
    .select(sql<number>`count(*)::int`.as("recent"))
    .where("ownerId", "=", viewer)
    .where("createdAt", ">", sql<Date>`now() - interval '1 hour'`)
    .executeTakeFirstOrThrow();
  if (recent >= UPLOADS_PER_HOUR)
    throw new ORPCError("TOO_MANY_REQUESTS", {
      message: "That’s a lot of uploads. Try again in an hour.",
    });
}

/** Writes down what is about to be uploaded and says where to send it. */
export async function startUpload(db: Database, viewer: string, upload: NewUpload) {
  const { kind, type, bytes, width, height, seconds = null, color = null, smallBytes } = upload;
  const smallType = upload.smallType ?? (kind === "image" ? type : "image/jpeg");
  const allowed = KINDS[kind];
  if (!isFileType(type) || !isFileType(smallType) || !allowed.types.includes(type))
    throw invalid("That kind of file can’t be posted.");
  if (bytes > allowed.bytes)
    throw invalid(`That file is too big. The most is ${allowed.bytes / 1024 / 1024} MB.`);
  if (kind === "video" && (seconds === null || seconds <= 0 || seconds > LIMITS.videoSeconds + 1))
    throw invalid(`A video can be up to ${LIMITS.videoSeconds} seconds long.`);

  await checkPace(db, viewer);
  const file = {
    id: newId(),
    kind,
    key: newKey(type),
    smallKey: smallBytes ? newKey(smallType) : null,
    width,
    height,
    seconds,
    color,
  };
  await db
    .insertInto("media")
    .values({ ...file, ownerId: viewer, type, bytes })
    .execute();
  return {
    media: toMedia({ ...file, alt: "" }),
    put: await storage().uploadUrl(file.key, type, bytes),
    putSmall:
      file.smallKey && smallBytes
        ? await storage().uploadUrl(file.smallKey, smallType, smallBytes)
        : null,
  };
}

const BATCH = 100;

/** Deletes uploads from more than a day ago that no post and no draft uses. */
export async function removeUnusedUploads(db: Database) {
  let found: number;
  do {
    found = await transact(db, async (tx) => {
      const unused = await tx
        .selectFrom("media")
        .select(["id", "key", "smallKey"])
        .where("postId", "is", null)
        .where("createdAt", "<", sql<Date>`now() - interval '1 day'`)
        .where(
          sql<boolean>`NOT EXISTS (
            SELECT FROM drafts WHERE user_id = owner_id AND jsonb_path_exists(
              body, '$.parts[*].media[*].id ? (@ == $id)', jsonb_build_object('id', media.id)
            )
          )`,
        )
        .limit(BATCH)
        .forUpdate()
        .skipLocked()
        .execute();
      if (unused.length === 0) return 0;
      // Files first: when that fails, the rows are still there for the next try.
      await removeFiles(unused.flatMap(({ key, smallKey }) => (smallKey ? [key, smallKey] : key)));
      await tx
        .deleteFrom("media")
        .where(
          "id",
          "in",
          unused.map(({ id }) => id),
        )
        .execute();
      return unused.length;
    });
  } while (found === BATCH);
}

const HOUR = 3_600_000;
let nextCleanUp = 0;

/** For the publisher's loop, which must not wait for it. */
export function cleanUpHourly(db: Database) {
  if (Date.now() < nextCleanUp) return;
  nextCleanUp = Date.now() + HOUR;
  removeUnusedUploads(db).catch((error: unknown) => console.error("[media]", error));
}
