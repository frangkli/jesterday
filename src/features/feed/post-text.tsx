import { Link } from "@tanstack/react-router";
import { createContext, Fragment, type ReactNode, use } from "react";

import { cn } from "#/lib/cn.ts";
import { displayUrl, type Entity, parseEntities } from "#/shared/text.ts";

/** On the search page, the words that were looked for. Posts mark them in their text. */
export const SearchedFor = createContext("");

function marked(text: string, words: string): ReactNode {
  const at = words ? text.toLowerCase().indexOf(words) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-fill-strong text-inherit shadow-[0_0_0_1.5px_var(--fill-strong)]">
        {text.slice(at, at + words.length)}
      </mark>
      {marked(text.slice(at + words.length), words)}
    </>
  );
}

const linkClass = "rounded-[3px] decoration-ink/30 underline-offset-2 hover:underline";

function EntityLink({ entity }: { entity: Entity }) {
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
          {displayUrl(text)}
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
          <EntityLink entity={entity} />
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
