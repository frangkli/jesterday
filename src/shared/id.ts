const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
export const ID_PATTERN = /^[0-9a-z]{16}$/;

/**
 * A 16 character id: eight for the time, eight at random. Later ids sort after earlier ones.
 * Clients make their own, so sending the same post twice still makes one post.
 */
export function newId(now = Date.now()) {
  const time = Math.floor(now).toString(36).padStart(8, "0");
  const random = crypto.getRandomValues(new Uint32Array(8));
  return time + Array.from(random, (value) => ALPHABET[value % 36]).join("");
}
