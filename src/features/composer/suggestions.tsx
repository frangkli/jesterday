import { Popover } from "@base-ui/react/popover";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, type RefObject, useId, useState } from "react";

import { orpc } from "#/lib/api.ts";
import { cn } from "#/lib/cn.ts";
import { plural } from "#/lib/plural.ts";
import { usePaused } from "#/lib/use-paused.ts";
import type { Person } from "#/shared/contract.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { useFloating } from "#/ui/surface.tsx";

/** A name or a tag that is being typed, right before the caret. */
interface Token {
  kind: "@" | "#";
  words: string;
  /** Where its `@` or `#` is in the text. */
  start: number;
}

/** What may stand before one is what parseEntities asks for. */
const MENTION = /(?:^|[^\w@＠!#$%&*])[@＠](\w{1,15})$/;
const HASHTAG = /(?:^|[^\p{L}\p{M}\p{Nd}_&])[#＃]([\p{L}\p{M}\p{Nd}_]{1,50})$/u;

export function tokenBefore(text: string): Token | null {
  const mention = MENTION.exec(text)?.[1];
  const words = mention ?? HASHTAG.exec(text)?.[1];
  if (!words) return null;
  return { kind: mention ? "@" : "#", words, start: text.length - words.length - 1 };
}

/** As many as fit without scrolling. */
const SHOWN = 6;
const PAUSE_MS = 250;

interface Suggestion {
  /** What it puts in the text. */
  text: string;
  person?: Person;
}

/** Whether one of its words starts with what was typed. */
const fits = ({ text, person }: Suggestion, typed: string) =>
  ` ${text.slice(1)} ${person?.name ?? ""}`.toLowerCase().includes(` ${typed.toLowerCase()}`);

function useMatches(token: Token | null): Suggestion[] {
  const { kind, words = "" } = token ?? {};
  // The first letter is looked up at once, and the rest once someone pauses.
  const [first = ""] = words;
  const q = usePaused(words, PAUSE_MS) || first;
  const people = useQuery({
    ...orpc.people.find.queryOptions({ input: { q } }),
    enabled: kind === "@" && q !== "",
    placeholderData: keepPreviousData,
  });
  const tags = useQuery({
    ...orpc.search.tags.queryOptions({ input: { q } }),
    enabled: kind === "#" && q !== "",
    placeholderData: keepPreviousData,
  });
  const { isPlaceholderData } = kind === "@" ? people : tags;
  const found: Suggestion[] =
    kind === "@"
      ? (people.data ?? []).map((person) => ({ text: `@${person.handle}`, person }))
      : (tags.data ?? []).map(({ tag }) => ({ text: `#${tag}` }));
  if (q === words && !isPlaceholderData) return found;
  // The answer for this word is on its way. Until then Enter must not put in someone it isn't about.
  return found.filter((one) => fits(one, words));
}

interface Options {
  field: RefObject<HTMLTextAreaElement | null>;
  /** The copy of the text behind the field, which tells where a letter is on the screen. */
  copy: RefObject<HTMLElement | null>;
  text: string;
}

/** Offers people after `@` and tags after `#`, at the caret, while the keyboard stays in the text. */
export function useSuggestions({ field, copy, text }: Options) {
  const id = useId();
  const popup = useFloating("max-h-(--available-height) w-72 overflow-y-auto p-1");
  const [token, setToken] = useState<Token | null>(null);
  const [highlight, setHighlight] = useState(0);
  /** The word it was closed for. It stays away until another one is started. */
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const found = useMatches(token);
  // A tag that is written out needs no help.
  const isDone = found.length === 1 && found[0]?.text === token?.kind + (token?.words ?? "");
  const matches = isDone ? [] : found.slice(0, SHOWN);
  const isOpen = token !== null && token.start !== closedAt && matches.length > 0;
  const chosen = Math.min(highlight, matches.length - 1);

  const look = () => {
    const element = field.current;
    if (!element) return;
    const { value, selectionStart, selectionEnd } = element;
    const next = selectionStart === selectionEnd ? tokenBefore(value.slice(0, selectionEnd)) : null;
    if (next?.words !== token?.words || next?.start !== token?.start) setHighlight(0);
    if (!next) setClosedAt(null);
    setToken(next);
  };

  const close = () => setClosedAt(token?.start ?? null);

  const pick = ({ text: word }: Suggestion) => {
    const element = field.current;
    if (!element || !token) return;
    const end = token.start + token.words.length + 1;
    element.focus();
    element.setSelectionRange(token.start, end);
    // The only way to change a field that the browser's own undo knows about.
    // oxlint-disable-next-line typescript/no-deprecated
    document.execCommand("insertText", false, /^\s/.test(text.slice(end)) ? word : `${word} `);
    setToken(null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isOpen || event.nativeEvent.isComposing) return;
    const actions: Record<string, () => void> = {
      ArrowDown: () => setHighlight((chosen + 1) % matches.length),
      ArrowUp: () => setHighlight((chosen - 1 + matches.length) % matches.length),
      Enter: () => pick(matches[chosen]!),
      Tab: () => pick(matches[chosen]!),
      // Only the list. Whatever else listens for it on the page would close as well.
      Escape: () => {
        event.nativeEvent.stopImmediatePropagation();
        close();
      },
    };
    const isPlain = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
    const action = isPlain && actions[event.key];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };

  /** Where the `@` is. The list stays there while the word grows. */
  const anchor = {
    getBoundingClientRect: () => {
      const range = document.createRange();
      let left = token?.start ?? 0;
      const letters = document.createTreeWalker(copy.current!, NodeFilter.SHOW_TEXT);
      while (letters.nextNode()) {
        const { currentNode: node } = letters;
        const length = node.textContent?.length ?? 0;
        if (left < length) {
          range.setStart(node, left);
          range.setEnd(node, left + 1);
          break;
        }
        left -= length;
      }
      return range.getBoundingClientRect();
    },
    contextElement: copy.current ?? undefined,
  };

  const count = matches.length;
  return {
    look,
    onKeyDown,
    /** What there is to choose from, for whoever can't see it. */
    said: isOpen && (token.kind === "#" ? plural(count, "tag") : plural(count, "person", "people")),
    field: {
      onSelect: look,
      "aria-autocomplete": "list" as const,
      "aria-controls": isOpen ? id : undefined,
      "aria-activedescendant": isOpen ? `${id}-${chosen}` : undefined,
    },
    list: (
      <Popover.Root open={isOpen} onOpenChange={(open) => !open && close()}>
        <Popover.Portal>
          <Popover.Positioner
            anchor={anchor}
            align="start"
            alignOffset={-10}
            sideOffset={6}
            collisionPadding={12}
            className="z-50"
          >
            <Popover.Popup
              // The list in it has a role and a name. This is only the box around it.
              role="presentation"
              initialFocus={false}
              finalFocus={false}
              className={popup}
            >
              <div id={id} role="listbox" aria-label={token?.kind === "#" ? "Tags" : "People"}>
                {matches.map((match, index) => (
                  <Option
                    key={match.text}
                    id={`${id}-${index}`}
                    match={match}
                    isChosen={index === chosen}
                    onHighlight={() => setHighlight(index)}
                    onPick={() => pick(match)}
                  />
                ))}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
  };
}

interface OptionProps {
  id: string;
  match: Suggestion;
  isChosen: boolean;
  onHighlight: () => void;
  onPick: () => void;
}

function Option({ id, match: { text, person }, isChosen, onHighlight, onPick }: OptionProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={isChosen}
      tabIndex={-1}
      // The keyboard stays in the text, also the one on a phone.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onPointerMove={() => !isChosen && onHighlight()}
      onClick={onPick}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-2.5 select-none active:bg-fill-strong",
        person ? "min-h-12" : "min-h-9 touch:min-h-11",
        isChosen && "bg-fill",
      )}
    >
      {person ? (
        <>
          <Avatar person={person} size={32} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-14 font-medium">{person.name}</span>
            <span className="block truncate text-13 text-ink-3">{text}</span>
          </span>
        </>
      ) : (
        <span className="truncate text-14">{text}</span>
      )}
    </div>
  );
}
