/**
 * What `posts.parts` holds. It is written once and never edited, so everything needed to draw it is
 * inside. A post waits up to 18 months and is read by whatever version runs then: what you add here is
 * missing in it, so make that optional, and never rename or remove anything.
 */
export interface StoredMedia {
  id: string;
  kind: "image" | "gif" | "video";
  /** Keys in our storage, or whole addresses for GIFs that live elsewhere. */
  key: string;
  smallKey: string | null;
  width: number;
  height: number;
  seconds: number | null;
  alt: string;
  color: string | null;
}

export interface StoredPart {
  text: string;
  media: StoredMedia[];
  poll: { options: string[]; minutes: number } | null;
  /** The address whose preview is shown under the text. The preview itself is in `link_cards`. */
  link: string | null;
}

/**
 * Where a writer's own preview is in `link_cards`. Nobody else gets it: a card that is there already
 * would tell that somebody has a post waiting. Once a post with that link is out, everyone shares the
 * one under the address alone. No address begins with an id and a space, so they can't be mixed up.
 */
export const cardKey = (writer: string, address: string) => `${writer} ${address}`;

/** For jsonb. Postgres refuses a zero character and half an emoji, which a cut-off text can end in. */
export const toJson = (value: unknown) =>
  JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "string" ? item.toWellFormed().replaceAll("\0", "") : item,
  );
