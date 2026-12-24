import { type ClipboardEvent, type KeyboardEvent, useEffect, useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { type DraftPart, isEmptyPart, lastLink } from "#/state/draft.ts";
import { SmallCloseIcon } from "#/ui/icons.tsx";

import { Attachments } from "./attachments.tsx";
import { LinkPreview } from "./link-preview.tsx";
import { PollFields } from "./poll-fields.tsx";
import { WritingField } from "./writing-field.tsx";

interface ComposerPartProps {
  part: DraftPart;
  /** Counted from 0. */
  index: number;
  count: number;
  placeholder: string;
  /** How tall it is at least, as a class. */
  room: string;
  autoFocus: boolean;
  readOnly: boolean;
  onChange: (changes: Partial<DraftPart>) => void;
  onFocus: () => void;
  onPaste: (event: ClipboardEvent) => void;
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
  onPaste,
  onRemove,
  onDescribe,
}: ComposerPartProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const { text, media, poll, closedLink } = part;
  const link = media.length === 0 ? lastLink(text) : null;

  useEffect(() => {
    if (!autoFocus) return;
    const element = field.current;
    element?.focus();
    element?.setSelectionRange(element.value.length, element.value.length);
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
        onPaste={onPaste}
        readOnly={readOnly}
        placeholder={placeholder}
        label={index === 0 ? "Write a post" : `Part ${index + 1}`}
        className={cn(
          "text-16 transition-[min-height] duration-320 ease-out",
          room,
          count > 1 && "pr-8",
        )}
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
      {media.length > 0 && (
        <Attachments
          media={media}
          onChange={(next) => onChange({ media: next })}
          onDescribe={onDescribe}
        />
      )}
      {poll && <PollFields poll={poll} onChange={(next) => onChange({ poll: next })} />}
      {link && link !== closedLink && (
        <LinkPreview url={link} onClose={() => onChange({ closedLink: link })} />
      )}
    </div>
  );
}
