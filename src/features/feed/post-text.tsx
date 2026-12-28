import { Link } from "@tanstack/react-router";
import { createContext, Fragment, type ReactNode, use } from "react";

import { cn } from "#/lib/cn.ts";
import { isUnspaced } from "#/shared/search.ts";
import { displayUrl, type Entity, parseEntities } from "#/shared/text.ts";

/** On the search page, the words that were looked for. Posts mark them in their text. */
export const SearchedFor = createContext<string[]>([]);

/** A letter with its marks apart from it, so that one without them can be found in it. */
const apart = (text: string) => text.normalize("NFD");

/**
 * Marks what search looks at: whole words, because "art" is not in "start", and in languages without
 * spaces any part. Accents make no difference.
 */
function marked(text: string, words: string[]): ReactNode {
  if (words.length === 0) return text;
  const any = words
    .map((word) => {
      if (isUnspaced(word)) return RegExp.escape(apart(word));
      const letters = Array.from(apart(word).replaceAll(/\p{M}/gu, ""), (letter) =>
        RegExp.escape(letter),
      );
      return `(?<![\\p{L}\\p{N}])${letters.join("\\p{M}*")}\\p{M}*(?![\\p{L}\\p{N}])`;
    })
    .join("|");
  const found = new RegExp(`(${any})`, "giu");
  // Splitting by a group keeps it, so every second piece is a word.
  return apart(text)
    .split(found)
    .map((piece) => piece.normalize("NFC"))
    .map((piece, index) =>
      index % 2 === 0 ? (
        piece
      ) : (
        <mark
          // Pieces of one text never change places.
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
          className="rounded-[3px] bg-fill-strong text-inherit shadow-[0_0_0_1.5px_var(--fill-strong)]"
        >
          {piece}
        </mark>
      ),
    );
}

const linkClass = "rounded-[3px] decoration-ink/30 underline-offset-2 hover:underline";

interface EntityLinkProps {
  entity: Entity;
  /** The text that follows it. */
  after: string;
}

/** Has a direction of its own: in a line of Arabic, "@kofi" would otherwise read "kofi@". */
function EntityLink({ entity, after }: EntityLinkProps) {
  const { type, text, value } = entity;
  switch (type) {
    case "mention":
      return (
        <Link
          dir="auto"
          to="/$handle"
          params={{ handle: value }}
          preload={false}
          className={linkClass}
        >
          {text}
        </Link>
      );
    case "hashtag":
    case "cashtag":
      return (
        <Link dir="auto" to="/search" search={{ q: text }} preload={false} className={linkClass}>
          {text}
        </Link>
      );
    case "url":
      return (
        <a
          dir="auto"
          href={value}
          target="_blank"
          rel="noreferrer nofollow ugc"
          className="rounded-[3px] underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
        >
          {displayUrl(text, after)}
        </a>
      );
  }
}

/** The words of a post, with links, mentions and hashtags that work. */
export function RichText({ children: text }: { children: string }) {
  const words = use(SearchedFor);
  const entities = parseEntities(text);
  return (
    <>
      {entities.map((entity, index) => (
        <Fragment key={entity.start}>
          {marked(text.slice(entities[index - 1]?.end ?? 0, entity.start), words)}
          <EntityLink entity={entity} after={text.slice(entity.end)} />
        </Fragment>
      ))}
      {marked(text.slice(entities.at(-1)?.end ?? 0), words)}
    </>
  );
}

export function PostText({ children, className }: { children: string; className?: string }) {
  return (
    <p
      dir="auto"
      className={cn(
        // Every line has a direction of its own, as while it was being written.
        "text-15 text-pretty wrap-break-word whitespace-pre-wrap text-ink [unicode-bidi:plaintext]",
        className,
      )}
    >
      <RichText>{children}</RichText>
    </p>
  );
}
