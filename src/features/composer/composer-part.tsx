import { AnimatePresence } from "motion/react";
import { type KeyboardEvent, useEffect, useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { focusAtEnd } from "#/lib/focus-at-end.ts";
import { type DraftPart, isEmptyPart, lastLink } from "#/state/draft.ts";
import { SmallCloseIcon } from "#/ui/icons.tsx";

import { Attachments } from "./attachments.tsx";
import { LinkPreview } from "./link-preview.tsx";
import { PollFields } from "./poll-fields.tsx";
import { Unfold } from "./unfold.tsx";
import { WritingField } from "./writing-field.tsx";

interface ComposerPartProps {
  part: DraftPart;
  /** Counted from 0. */
  index: number;
  count: number;
  placeholder: string;
  /** How tall the text is at least, in pixels. */
  room: number;
  autoFocus: boolean;
  readOnly: boolean;
  onChange: (changes: Partial<DraftPart>) => void;
  onFocus: () => void;
  onRemove: () => void;
  onDescribe: (key: string) => void;
}

/** One part of a post: its words and what goes with them. */
export function ComposerPart({
  part,
  index,
  count,
  placeholder,
  room,
  autoFocus,
  readOnly,
  onChange,
  onFocus,
  onRemove,
  onDescribe,
}: ComposerPartProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const { text, media, poll, closedLink } = part;
  const link = media.length === 0 ? lastLink(text) : null;

  useEffect(() => {
    if (autoFocus) focusAtEnd(field.current);
  }, [autoFocus]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Backspace" || index === 0 || !isEmptyPart(part)) return;
    // Or it would also delete a letter where the keyboard goes next.
    event.preventDefault();
    onRemove();
  };

  return (
    <div data-part={part.key} className="relative" onFocus={onFocus}>
      <WritingField
        ref={field}
        value={text}
        onChange={(next) => onChange({ text: next })}
        onKeyDown={onKeyDown}
        readOnly={readOnly}
        placeholder={placeholder}
        label={index === 0 ? "Write a post" : `Part ${index + 1}`}
        room={room}
        className={cn("text-16", count > 1 && "pr-8")}
      />
      {count > 1 && (
        <button
          type="button"
          aria-label={`Remove part ${index + 1}`}
          onClick={onRemove}
          className="press hit absolute! top-0 -right-1 flex size-6 items-center justify-center rounded-md text-ink-3 hover:bg-fill hover:text-ink"
        >
          <SmallCloseIcon />
        </button>
      )}
      <AnimatePresence initial={false}>
        {media.length > 0 && (
          <Unfold key="media">
            <Attachments
              media={media}
              onChange={(next) => {
                onChange({ media: next });
                // The button that took the last one away is gone as well.
                if (next.length === 0) field.current?.focus();
              }}
              onDescribe={onDescribe}
            />
          </Unfold>
        )}
        {poll && (
          <Unfold key="poll">
            <PollFields poll={poll} onChange={(next) => onChange({ poll: next })} />
          </Unfold>
        )}
      </AnimatePresence>
      {link && link !== closedLink && (
        <LinkPreview url={link} onClose={() => onChange({ closedLink: link })} />
      )}
    </div>
  );
}
