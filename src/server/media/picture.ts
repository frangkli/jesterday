import { newKey, realType } from "./file.ts";
import { getPublic, type Internet, readUpTo } from "./public.ts";
import { storage } from "./storage.ts";

const PICTURE_TIME = 8_000;
/** They are shown small, and we keep them for as long as someone's post does. */
const PICTURE_BYTES = 1_000_000;

/**
 * Copies a picture from a public address into our storage and returns its key, or null when there is
 * none to be had. Never link to one directly: its site would see who looks at it and could change it.
 */
export async function copyPicture(address: string, via?: Internet): Promise<string | null> {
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
