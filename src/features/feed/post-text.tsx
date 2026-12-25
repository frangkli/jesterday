import { Link } from "@tanstack/react-router";
import { createContext, Fragment, type ReactNode, use } from "react";

import { cn } from "#/lib/cn.ts";
import { displayUrl, type Entity, parseEntities } from "#/shared/text.ts";

/** On the search page, the words that were looked for. Posts mark them in their text. */
export const SearchedFor = createContext<string[]>([]);

/** Whole words only, because that is how they are found: "art" is not in "start". */
function marked(text: string, words: string[]): ReactNode {
  if (words.length === 0) return text;
  const any = words.map((word) => RegExp.escape(word)).join("|");
  const found = new RegExp(`(?<![\\p{L}\\p{N}])(${any})(?![\\p{L}\\p{N}])`, "giu");
  // Splitting by a group keeps it, so every second piece is a word.
  return text.split(found).map((piece, index) =>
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

function EntityLink({ entity, after }: EntityLinkProps) {
  const { type, text, value } = entity;
  switch (type) {
    case "mention":
      return (
        <Link to="/$handle" params={{ handle: value }} preload={false} className={linkClass}>
          {text}
        </Link>
      );
    case "hashtag":
    case "cashtag":
      return (
        <Link to="/search" search={{ q: text }} preload={false} className={linkClass}>
          {text}
        </Link>
      );
    case "url":
      return (
        <a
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
      className={cn("text-15 text-pretty wrap-break-word whitespace-pre-wrap text-ink", className)}
    >
      <RichText>{children}</RichText>
    </p>
  );
}
