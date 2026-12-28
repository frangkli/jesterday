import type { Media } from "#/shared/contract.ts";
import { shortenLinks } from "#/shared/text.ts";

const KINDS = { image: "Photo", gif: "GIF", video: "Video" } as const;

/** What someone wrote, as plain text, or what they added when they wrote nothing. */
export const plainWords = (text: string, [first]: Media[]) =>
  shortenLinks(text.trim()) || (first ? KINDS[first.kind] : "");
