import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { searchPeopleQuery, trendsQuery } from "#/lib/queries.ts";
import { usePaused } from "#/lib/use-paused.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { useRecentSearches } from "#/state/recent-searches.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { ClockIcon, HashIcon, SmallSearchIcon } from "#/ui/icons.tsx";

const PEOPLE = 5;
const OTHERS = 3;
const PAUSE_MS = 90;

type Suggestion =
  | { kind: "words" | "recent" | "tag"; words: string }
  | { kind: "person"; person: PersonCard };

const keyOf = (suggestion: Suggestion) =>
  suggestion.kind === "person" ? suggestion.person.id : `${suggestion.kind} ${suggestion.words}`;

/** What someone may be about to look for. The first is always just what they typed. */
function useSuggestions(typed: string): Suggestion[] {
  const paused = usePaused(typed, PAUSE_MS);
  const { data: people } = useInfiniteQuery({
    ...searchPeopleQuery(paused),
    enabled: paused !== "",
    // The last ones stay until the next are here, so the list doesn't blink with every letter.
    placeholderData: keepPreviousData,
  });
  const { data: trends = [] } = useQuery(trendsQuery);
  const { searches } = useRecentSearches();
  const start = typed.toLowerCase().replace(/^#/, "");
  const starts = (text: string) => text.toLowerCase().startsWith(start);
  return [
    { kind: "words", words: typed },
    ...searches
      .filter((words) => words !== typed && words.toLowerCase().startsWith(typed.toLowerCase()))
      .slice(0, OTHERS)
      .map((words) => ({ kind: "recent" as const, words })),
    ...trends
      .filter(({ tag }) => starts(tag) && `#${tag}`.toLowerCase() !== typed.toLowerCase())
      .slice(0, OTHERS)
      .map(({ tag }) => ({ kind: "tag" as const, words: `#${tag}` })),
    ...(people?.pages[0]?.items ?? [])
      .slice(0, PEOPLE)
      .map((person) => ({ kind: "person" as const, person })),
  ];
}

/** The list under the field, and what the field needs to be moved through with the arrow keys. */
export function useSuggestionList(typed: string, search: (words: string) => void) {
  const navigate = useNavigate();
  const id = useId();
  const suggestions = useSuggestions(typed);
  const [{ at, about }, setHighlight] = useState({ at: 0, about: typed });
  // Another letter, and the first one is what they typed again.
  const highlighted = about === typed ? Math.min(at, suggestions.length - 1) : 0;
  const highlight = (next: number) =>
    setHighlight({ at: (next + suggestions.length) % suggestions.length, about: typed });

  const choose = (suggestion: Suggestion | undefined) => {
    if (suggestion?.kind === "person")
      void navigate({ to: "/$handle", params: { handle: suggestion.person.handle } });
    else if (suggestion) search(suggestion.words);
  };

  return {
    field: {
      role: "combobox",
      "aria-autocomplete": "list",
      "aria-expanded": true,
      "aria-controls": id,
      "aria-activedescendant": `${id}-${highlighted}`,
      onKeyDown: (event: KeyboardEvent) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (by !== undefined) highlight(highlighted + by);
        // Enter also ends a word in Japanese or Chinese, which is not a choice yet.
        else if (event.key === "Enter" && !event.nativeEvent.isComposing)
          choose(suggestions[highlighted]);
        else return;
        event.preventDefault();
      },
    } as const,
    list: (
      <div
        id={id}
        role="listbox"
        aria-label="Suggestions"
        className="-mx-2 pt-2 max-tablet:mx-0 max-tablet:px-2"
      >
        {suggestions.map((suggestion, index) => (
          <div
            key={keyOf(suggestion)}
            id={`${id}-${index}`}
            role="option"
            tabIndex={-1}
            aria-selected={index === highlighted}
            // The keyboard stays in the field.
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={() => index !== highlighted && highlight(index)}
            onClick={() => choose(suggestion)}
            className={cn(
              "flex h-11 items-center gap-3 rounded-lg px-2 text-15 select-none",
              index === highlighted && "bg-fill",
            )}
          >
            <Row suggestion={suggestion} />
          </div>
        ))}
      </div>
    ),
  };
}

const Icon = ({ children }: { children: ReactNode }) => (
  <span className="flex size-7 shrink-0 items-center justify-center text-ink-3">{children}</span>
);

function Row({ suggestion }: { suggestion: Suggestion }) {
  switch (suggestion.kind) {
    case "person": {
      const { person } = suggestion;
      return (
        <>
          <Avatar person={person} size={28} />
          <span className="truncate font-medium">{person.name}</span>
          <span className="-ml-1.5 truncate text-14 text-ink-3">@{person.handle}</span>
        </>
      );
    }
    case "words":
      return (
        <>
          <Icon>
            <SmallSearchIcon />
          </Icon>
          <span className="truncate">
            Search for <span className="font-medium">{suggestion.words}</span>
          </span>
        </>
      );
    case "recent":
      return (
        <>
          <Icon>
            <ClockIcon />
          </Icon>
          <span className="truncate">{suggestion.words}</span>
        </>
      );
    case "tag":
      return (
        <>
          <Icon>
            <HashIcon />
          </Icon>
          <span className="truncate">{suggestion.words.slice(1)}</span>
        </>
      );
  }
}
