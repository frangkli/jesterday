import { randomBytes } from "node:crypto";

/** Every kind of file we keep, and the ending that says so in its key. */
const ENDINGS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["image/avif", "avif"],
  ["video/mp4", "mp4"],
] as const);
export type FileType = Parameters<typeof ENDINGS.get>[0];

export const isFileType = (type: string): type is FileType =>
  ENDINGS.keys().some((known) => known === type);

/** Whoever knows a key can open the file, so nobody may guess one. */
export const newKey = (type: FileType) => `${randomBytes(20).toString("hex")}.${ENDINGS.get(type)}`;

/** The type is part of the key, so it can't be lost. Null for a key we never made. */
export function typeOf(key: string): FileType | null {
  const ending = /^[0-9a-f]{40}\.([0-9a-z]+)$/.exec(key)?.[1];
  for (const [type, known] of ENDINGS) if (known === ending) return type;
  return null;
}

/** Enough of a file for `realType`. */
export const HEAD_BYTES = 16;

/** What a file really is, by its first bytes. SVG is missing, because it can carry a script. */
export function realType(head: Uint8Array): FileType | null {
  const text = new TextDecoder("latin1").decode(head.subarray(0, HEAD_BYTES));
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (text.slice(1, 8) === "PNG\r\n\u001A\n") return "image/png";
  if (/^GIF8[79]a/.test(text)) return "image/gif";
  if (/^RIFF[^]{4}WEBP/.test(text)) return "image/webp";
  if (/^[^]{4}ftypavi[fs]/.test(text)) return "image/avif";
  // The same container also holds iPhone photos and QuickTime films, which most browsers can't show.
  if (/^[^]{4}ftyp(?!hei|hev|mif|msf|qt)/.test(text)) return "video/mp4";
  return null;
}
