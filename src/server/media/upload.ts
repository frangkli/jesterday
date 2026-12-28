import { type Insertable, sql } from "kysely";

import type { Media } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { LIMITS } from "#/shared/limits.ts";

import { type Database, transact } from "../db.ts";
import { invalid } from "../errors.ts";
import { checkPace, tooMuch } from "../pace.ts";
import { toMedia } from "../posts/read.ts";
import type { DB } from "../schema.gen.ts";
import { type FileType, isFileType, newKey } from "./file.ts";
import { letGo, storage } from "./storage.ts";

/** Enough for two of the longest posts, full of photos. */
const UPLOADS_PER_HOUR = 2 * LIMITS.partsPerPost * LIMITS.mediaPerPart;
/** The same, full of videos. */
const BYTES_PER_DAY = 2 * LIMITS.partsPerPost * LIMITS.videoBytes;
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

/** Fails for someone who adds one file after the other, or more than we want to store. */
export const saveUpload = (db: Database, upload: Insertable<DB["media"]>) =>
  transact(db, async (tx) => {
    const { ownerId, bytes } = upload;
    const theirs = sql<{
      at: Date;
    }>`SELECT bytes, created_at AS at FROM media WHERE owner_id = ${ownerId}`;
    const pace = { most: UPLOADS_PER_HOUR, minutes: 60, again: "in an hour" };
    await checkPace(tx, ownerId, "uploads", theirs, pace);
    const { rows } = await sql<{ isOver: boolean }>`
      SELECT sum(bytes) + ${bytes} > ${BYTES_PER_DAY} AS is_over FROM (${theirs}) upload
      WHERE at > now() - interval '1 day'`.execute(tx);
    if (rows[0]?.isOver) throw tooMuch("uploads", "tomorrow");
    await tx.insertInto("media").values(upload).execute();
  });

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
  await saveUpload(db, { ...file, ownerId: viewer, type, bytes: bytes + (smallBytes ?? 0) });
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

/** Lets go of uploads from more than a day ago that no post and no draft uses. */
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
      await letGo(
        tx,
        unused.flatMap(({ key, smallKey }) => [key, smallKey]),
      );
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
