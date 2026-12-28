import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { type KeyboardEvent, type ReactNode, type RefObject, useId, useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { settle } from "#/lib/motion.ts";
import { MAX_TEXT_UNITS, MAX_WEIGHT, parseEntities, weightedLength } from "#/shared/text.ts";
import { remainingIn } from "#/state/draft.ts";

import { NEARLY_FULL } from "./small.tsx";
import { useSuggestions } from "./suggestions.tsx";

/** From here on a screen reader is told that there is little room left. */
const HURRY = 20;

interface WritingFieldProps {
  /** Lets the owner put the keyboard in it. */
  ref: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  label: string;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  readOnly?: boolean;
  /** Finds the field by the post it answers. */
  "data-reply-field"?: string;
  /** How tall it is at least, in rem. */
  room?: number;
  className?: string;
}

/**
 * A field that grows with what is in it. The letters are the browser's own, so typing, undo, spelling,
 * dictation and every keyboard work as anywhere else. A copy behind it, laid out the same, gives it its
 * height, marks what turns into a link and what is too long, and knows where the caret is.
 */
export function WritingField({
  ref,
  value,
  onChange,
  placeholder,
  label,
  onKeyDown,
  room = 0,
  className,
  ...field
}: WritingFieldProps) {
  const copy = useRef<HTMLDivElement>(null);
  const isStill = useReducedMotion();
  const suggestions = useSuggestions({ field: ref, copy, text: value });
  const leftId = useId();
  const left = remainingIn(value);
  return (
    <m.div
      initial={false}
      // In step with whatever opens below it, so together they are one movement.
      animate={{ minHeight: `${room}rem` }}
      transition={isStill ? { duration: 0 } : settle}
      className={cn(
        "grid min-w-0 grid-cols-[minmax(0,1fr)] wrap-anywhere whitespace-pre-wrap *:col-start-1 *:row-start-1",
        className,
      )}
    >
      <div
        ref={copy}
        dir="auto"
        aria-hidden
        className="pointer-events-none text-transparent [unicode-bidi:plaintext]"
      >
        <Marks>{value}</Marks>{" "}
      </div>
      <textarea
        {...field}
        {...suggestions.field}
        ref={ref}
        dir="auto"
        value={value}
        rows={1}
        maxLength={MAX_TEXT_UNITS}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={leftId}
        onChange={(event) => {
          onChange(event.target.value);
          suggestions.look();
        }}
        onKeyDown={(event) => {
          suggestions.onKeyDown(event);
          if (!event.defaultPrevented) onKeyDown?.(event);
        }}
        className="block w-full min-w-0 resize-none overflow-hidden bg-transparent tracking-[inherit] wrap-anywhere outline-none [font:inherit]"
      />
      {suggestions.list}
      <span id={leftId} className="sr-only">
        {left < 0 ? `${-left} letters too many` : left <= NEARLY_FULL && `${left} letters left`}
      </span>
      {/* Said while someone types, so without a number that changes with every letter. */}
      <span role="status" className="sr-only">
        {suggestions.said ||
          (left < 0 ? "Too long" : left <= HURRY && `Up to ${HURRY} letters left`)}
      </span>
    </m.div>
  );
}

/** Where the text gets too long. */
function limitOf(text: string) {
  if (weightedLength(text) <= MAX_WEIGHT) return text.length;
  let [fits, over] = [0, text.length];
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    if (weightedLength(text.slice(0, middle)) <= MAX_WEIGHT) fits = middle;
    else over = middle;
  }
  return fits;
}

/** The text with its links, mentions and tags marked, and whatever is over the limit. */
function Marks({ children: text }: { children: string }) {
  const limit = limitOf(text);
  const marks = parseEntities(text).filter(({ start }) => start < limit);
  const pieces: ReactNode[] = [];
  let at = 0;
  for (const { start, end } of marks) {
    pieces.push(
      text.slice(at, start),
      <mark
        key={start}
        className="rounded-[4px] bg-fill-strong box-decoration-clone text-transparent"
      >
        {text.slice(start, Math.min(end, limit))}
      </mark>,
    );
    at = Math.min(end, limit);
  }
  return (
    <>
      {pieces}
      {text.slice(at, limit)}
      {limit < text.length && (
        <mark className="rounded-[4px] bg-liked-fill box-decoration-clone text-transparent">
          {text.slice(limit)}
        </mark>
      )}
    </>
  );
}
