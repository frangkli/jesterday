import { ORPCError } from "@orpc/server";
import { sql } from "kysely";
import pg from "pg";

import type { Me, Profile } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { HANDLE_WORDS, type HandleProblem, handleProblem, LIMITS } from "#/shared/limits.ts";

import { announce } from "../bus.ts";
import { type Database, transact } from "../db.ts";
import { env } from "../env.ts";
import { invalid } from "../errors.ts";
import { isNewcomer } from "../local/session.ts";
import { copyPicture } from "../media/picture.ts";
import { letGo, removeFiles, storage } from "../media/storage.ts";
import { countUnread } from "../people/notifications.ts";
import { loadProfile, loadWaiting } from "../people/profile.ts";
import { loadCards, type Viewer } from "../people/read.ts";
import { oneLine } from "../text.ts";
import { deleteAccount, publicKey, suggestionFrom } from "./clerk.ts";
import { accountsOf, addLogin, findUser } from "./logins.ts";
import { removePeople } from "./remove.ts";
import { accountOf } from "./viewer.ts";

interface Asker {
  viewer: Viewer;
  headers: Headers;
}

export async function loadMe(db: Database, { viewer, headers }: Asker): Promise<Me> {
  const features = {
    signIn: publicKey() !== null,
    clerkKey: publicKey(),
    signInWithX: env().SIGN_IN_WITH_X,
    local: env().LOCAL_TOOLS,
    klipyKey: env().KLIPY_KEY ?? null,
    termsUrl: env().TERMS_URL ?? null,
    privacyUrl: env().PRIVACY_URL ?? null,
  };
  if (viewer === null) {
    const setup = await suggestSetup(db, await accountOf(headers));
    return { person: null, setup, unread: 0, scheduled: 0, features };
  }
  const [cards, unread, waiting] = await Promise.all([
    loadCards(db, viewer, [viewer]),
    countUnread(db, viewer),
    loadWaiting(db, viewer),
  ]);
  return { person: cards[0] ?? null, setup: null, unread, scheduled: waiting.count, features };
}

const NOTHING_KNOWN = { handle: "", name: "", avatar: null };

/** For someone who signed in and has no profile yet. */
async function suggestSetup(db: Database, account: string | null): Promise<Me["setup"]> {
  if (account === null) return null;
  if (isNewcomer(account)) return NOTHING_KNOWN;
  try {
    const from = await suggestionFrom(account);
    if (!from) return null;
    const name = Array.from(oneLine(from.name)).slice(0, LIMITS.name).join("");
    return { handle: await freeHandle(db, from.handle), name, avatar: from.photo };
  } catch {
    // The form works without suggestions too.
    return NOTHING_KNOWN;
  }
}

/** The handle someone has elsewhere, or one close to it. Empty when nothing near it is free. */
async function freeHandle(db: Database, wanted: string) {
  const plain = wanted
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/\W+/g, "_")
    .replaceAll(/^_+|_+$/g, "")
    .slice(0, LIMITS.handleMax);
  if (plain === "") return "";
  for (const ending of ["", "1", "2", "3", String(Math.floor(Math.random() * 9000) + 1000)]) {
    const handle = plain.slice(0, LIMITS.handleMax - ending.length) + ending;
    if ((await findHandleProblem(db, null, handle)) === null) return handle;
  }
  return "";
}

export async function findHandleProblem(
  db: Database,
  viewer: Viewer,
  handle: string,
): Promise<HandleProblem | "taken" | null> {
  const problem = handleProblem(handle);
  if (problem) return problem;
  const owner = await db
    .selectFrom("users")
    .select("id")
    .where(sql`lower(handle)`, "=", handle.toLowerCase())
    .executeTakeFirst();
  return owner && owner.id !== viewer ? "taken" : null;
}

interface NewProfile {
  handle: string;
  name: string;
  bio?: string | undefined;
  avatarId?: string | null | undefined;
}

/** Makes the profile of someone who signed in for the first time. Doing it again changes nothing. */
export async function setUpProfile(db: Database, input: NewProfile, headers: Headers) {
  const account = await accountOf(headers);
  if (account === null) throw new ORPCError("UNAUTHORIZED", { message: "Sign in first." });
  const made = await findUser(db, account);
  if (made) return cardOf(db, made);

  checkHandle(input.handle);
  if (input.avatarId) throw invalid("Add a photo once your profile is there.");
  const about = { handle: input.handle, name: cleanName(input.name), bio: cleanBio(input.bio) };
  const keepsPhoto = input.avatarId === undefined && !isNewcomer(account);
  const photo = keepsPhoto ? (await suggestionFrom(account))?.photo : null;
  const avatar = photo ? await copyPicture(photo) : null;
  const id = newId();
  try {
    await transact(db, async (tx) => {
      await tx
        .insertInto("users")
        .values({ id, ...about, avatar })
        .execute();
      await addLogin(tx, account, id);
    });
  } catch (error) {
    await removeFiles(db, await letGo(db, [avatar]));
    // Two tabs at once: the other one was first.
    const other = await findUser(db, account);
    if (other) return cardOf(db, other);
    throw handleTaken(error);
  }
  return cardOf(db, id);
}

const cardOf = async (db: Database, id: string) => (await loadCards(db, id, [id]))[0]!;

interface Changes {
  name?: string | undefined;
  handle?: string | undefined;
  bio?: string | undefined;
  location?: string | undefined;
  website?: string | undefined;
  avatarId?: string | null | undefined;
  bannerId?: string | null | undefined;
}

/** Changes only what is given. */
export async function updateProfile(
  db: Database,
  viewer: string,
  { name, handle, bio, location, website, avatarId, bannerId }: Changes,
): Promise<Profile> {
  if (handle !== undefined) checkHandle(handle);
  let unused: string[];
  try {
    unused = await transact(db, async (tx) => {
      const before = await tx
        .selectFrom("users")
        .select(["avatar", "photo", "banner"])
        .where("id", "=", viewer)
        .forNoKeyUpdate()
        .executeTakeFirstOrThrow();
      const avatar = await takePhoto(tx, viewer, avatarId);
      const banner = await takePhoto(tx, viewer, bannerId);
      const changes = {
        ...(name === undefined ? {} : { name: cleanName(name) }),
        ...(handle === undefined ? {} : { handle }),
        ...(bio === undefined ? {} : { bio: cleanBio(bio) }),
        ...(location === undefined ? {} : { location: oneLine(location) }),
        ...(website === undefined ? {} : { website: cleanWebsite(website) }),
        ...(avatar && {
          avatar: avatar.smallKey ?? avatar.key,
          photo: avatar.smallKey && avatar.key,
        }),
        ...(banner && { banner: banner.key }),
      };
      if (Object.keys(changes).length === 0) return [];
      await tx.updateTable("users").set(changes).where("id", "=", viewer).execute();
      await announce(tx, { kind: "profile", to: viewer });
      return letGo(tx, [
        ...(avatar ? [before.avatar, before.photo] : []),
        // A banner is only shown large.
        ...(banner ? [before.banner, banner.smallKey] : []),
      ]);
    });
  } catch (error) {
    throw handleTaken(error);
  }
  await removeFiles(db, unused);
  return loadProfile(db, viewer, viewer);
}

/** From here on a photo belongs to the profile, so its upload is no longer a loose one to clean up. */
async function takePhoto(tx: Database, viewer: string, id: string | null | undefined) {
  if (id === undefined) return null;
  if (id === null) return { key: null, smallKey: null };
  const upload = await tx
    .deleteFrom("media")
    .where("id", "=", id)
    .where("ownerId", "=", viewer)
    .where("postId", "is", null)
    .where("kind", "=", "image")
    .returning(["key", "smallKey"])
    .executeTakeFirst();
  const files = upload ? [upload.key, ...(upload.smallKey ? [upload.smallKey] : [])] : [];
  const arrived = await Promise.all(files.map((key) => storage().has(key)));
  if (!upload || arrived.includes(false)) throw invalid("That photo is missing. Add it again.");
  return upload;
}

/** Removes the viewer for good, here and at Clerk. `typed` is their handle, to be sure they mean it. */
export async function removeProfile(db: Database, viewer: string, typed: string) {
  const { handle } = await db
    .selectFrom("users")
    .select("handle")
    .where("id", "=", viewer)
    .executeTakeFirstOrThrow();
  if (typed.trim().replace(/^@/, "").toLowerCase() !== handle.toLowerCase())
    throw invalid("Type your handle to delete your account.");
  const accounts = await accountsOf(db, viewer);
  await removePeople(db, [viewer], async () => {
    for (const account of accounts) if (!isNewcomer(account)) await deleteAccount(account);
  });
}

function checkHandle(handle: string) {
  const problem = handleProblem(handle);
  if (problem) throw invalid(HANDLE_WORDS[problem]);
}

/** What to tell someone when the database refused their handle. Any other error stays what it is. */
function handleTaken(error: unknown) {
  return error instanceof pg.DatabaseError && error.constraint === "users_handle"
    ? new ORPCError("HANDLE_TAKEN", { status: 409, message: HANDLE_WORDS.taken })
    : error;
}

function cleanName(text: string) {
  const name = oneLine(text);
  if (name === "") throw invalid("Enter a name.");
  return name;
}

const cleanBio = (text = "") => text.split("\n").map(oneLine).join("\n").trim();

function cleanWebsite(text: string) {
  const website = oneLine(text);
  if (website === "") return "";
  const url = URL.parse(/^https?:\/\//i.test(website) ? website : `https://${website}`);
  if (!url?.hostname.includes(".") || url.username || url.href.length > LIMITS.website)
    throw invalid("That website address doesn’t look right.");
  return url.href.replace(/\/$/, "");
}
