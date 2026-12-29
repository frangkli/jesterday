import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";

// oxlint-disable-next-line eslint/no-restricted-imports -- Only in what the server runs.
import { env } from "#/server/env.ts";
import type { PlainPost, Profile } from "#/shared/contract.ts";

import { readClock } from "./clock.ts";
import { formatLong } from "./dates.ts";

/** Where people reach us. Other sites only take whole addresses. */
const origin = createIsomorphicFn()
  .server(() => env().APP_URL ?? getRequestUrl().origin)
  .client(() => location.origin);

export interface Shared {
  type: "website" | "article" | "profile";
  title: string;
  words: string;
  /** Ours, from the root, or a whole address. */
  picture: string;
  /** Wide enough to stand above the words, instead of small beside them. */
  isWide: boolean;
}

/** Of a link to any page that has nothing better to say. */
export const SITE: Shared = {
  type: "website",
  title: "jesterday",
  words: "Write something today. People read it in a month.",
  picture: "/share.png",
  isWide: true,
};

const MOST_LETTERS = 240;

/** Only for a post its reader may see. Every other one looks like a page that doesn't exist. */
export function sharedPost({ author, kind, parts, sensitive, writtenAt }: PlainPost): Shared {
  const media = parts.flatMap((part) => part.media)[0];
  const picture = sensitive || !media ? null : media.kind === "image" ? media.small : media.poster;
  const text = parts
    .map((part) => part.text)
    .join(" ")
    .replaceAll(/\s+/g, " ")
    .trim();
  const start = text.length > MOST_LETTERS ? `${text.slice(0, MOST_LETTERS).trimEnd()}…` : text;
  // A reply went out right away, so there is only one day to tell.
  const written = kind === "post" && `Written ${formatLong(new Date(writtenAt), readClock())}`;
  return {
    type: "article",
    title: `${author.name} (@${author.handle})`,
    // The day first, because chats cut off the end.
    words: [written, start].filter(Boolean).join(" · "),
    picture: picture ?? author.avatar ?? SITE.picture,
    isWide: picture !== null || author.avatar === null,
  };
}

export const sharedProfile = ({ name, handle, bio, photo }: Profile): Shared => ({
  type: "profile",
  title: `${name} (@${handle})`,
  words: bio || `What ${name} writes here goes out at least a week later.`,
  picture: photo ?? SITE.picture,
  isWide: photo === null,
});

/** What other sites and messages show for a link. The closest route to the page has the last word. */
export function shareTags({ type, title, words, picture, isWide }: Shared) {
  return [
    { name: "description", content: words },
    { property: "og:site_name", content: SITE.title },
    { property: "og:type", content: type },
    { property: "og:title", content: title },
    { property: "og:description", content: words },
    { property: "og:image", content: new URL(picture, origin()).href },
    { name: "twitter:card", content: isWide ? "summary_large_image" : "summary" },
  ];
}

/** The one address of a page that has several, such as a post and each of its photos. */
export const canonical = (path: string) => ({
  rel: "canonical",
  href: new URL(path, origin()).href,
});
