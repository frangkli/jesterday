import type { ComponentProps, ReactNode } from "react";

import { cn } from "#/lib/cn.ts";
import type { Person } from "#/shared/contract.ts";
import { Count } from "#/ui/count.tsx";
import { CheckIcon, SmallCloseIcon, SmallPersonIcon } from "#/ui/icons.tsx";

import { Unfold } from "./unfold.tsx";

/** The number of letters left shows from here on. */
export const NEARLY_FULL = 40;

/** How many letters are left, or how many there are too many. The field itself says it to a screen reader. */
export const Remaining = ({ value }: { value: number }) =>
  value <= NEARLY_FULL && (
    <span aria-hidden className={cn("shrink-0 text-13", value < 0 ? "text-liked" : "text-ink-3")}>
      <Count value={Math.abs(value)} />
      {value < 0 && " over"}
    </span>
  );

interface TakeOutProps {
  label: string;
  onClick: () => void;
  /** Where it is, in whatever it takes out. */
  className: string;
}

export const TakeOut = ({ label, onClick, className }: TakeOutProps) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className={cn(
      "press hit absolute! flex size-6 items-center justify-center rounded-md text-ink-3 hover:bg-fill hover:text-ink",
      className,
    )}
  >
    <SmallCloseIcon />
  </button>
);

interface AttachedCardProps {
  children: ReactNode;
  /** Of the button that takes it out. */
  label: string;
  onRemove: () => void;
}

/** A link or a post that comes with the words. */
export const AttachedCard = ({ children, label, onRemove }: AttachedCardProps) => (
  <Unfold>
    <div className="relative [&_a]:mb-0 [&_a]:pr-9">
      {children}
      <TakeOut label={label} onClick={onRemove} className="top-2.5 right-1.5" />
    </div>
  </Unfold>
);

interface RailProps {
  /** Counted from 0. */
  index: number;
  count: number;
  /** Starts at the writer's photo. On a phone there is none, and it runs along the edge. */
  isUnderPhoto: boolean;
}

/** Holds the parts of a post together, as in the feed: a line, with a dot at each part. */
export function Rail({ index, count, isUnderPhoto }: RailProps) {
  const left = isUnderPhoto ? "-left-[25px]" : "-left-[9px]";
  const hasDot = index > 0 || !isUnderPhoto;
  return (
    <>
      {index > 0 && <span className={cn("absolute top-0 h-6 w-0.5 bg-ring-strong", left)} />}
      {index < count - 1 && (
        <span
          className={cn(
            "absolute bottom-0 w-0.5 bg-ring-strong",
            left,
            index > 0 ? "top-8" : hasDot ? "top-4" : "top-7 rounded-t-full",
          )}
        />
      )}
      {hasDot && (
        <span
          className={cn(
            "absolute size-1.5 rounded-full bg-faint",
            isUnderPhoto ? "-left-[27px]" : "-left-[11px]",
            index > 0 ? "top-[25px]" : "top-[9px]",
          )}
        />
      )}
    </>
  );
}

const chip =
  "press hit flex h-8 max-w-full items-center gap-1.5 rounded-lg px-2 text-13 text-ink-2 hover:bg-fill hover:text-ink max-tablet:h-9 [&_svg]:shrink-0";

const Chip = (props: ComponentProps<"button">) => (
  <button type="button" className={chip} {...props} />
);

function namesOf(people: Person[]) {
  const [first, second] = people;
  if (people.length > 2) return `${first?.name} and ${people.length - 1} others`;
  return second ? `${first?.name} and ${second.name}` : first?.name;
}

interface TagsAndWarningProps {
  tagged: Person[];
  onTag: () => void;
  sensitive: boolean;
  onSensitive: () => void;
}

/** What there is to say about photos, for the whole post. */
export const TagsAndWarning = ({ tagged, onTag, sensitive, onSensitive }: TagsAndWarningProps) => (
  <div className="mt-2 -mb-1.5 -ml-2 flex flex-wrap items-center">
    <Chip onClick={onTag}>
      <SmallPersonIcon />
      <span className="truncate">
        {tagged.length > 0 ? `With ${namesOf(tagged)}` : "Tag people"}
      </span>
    </Chip>
    <Chip onClick={onSensitive} aria-pressed={sensitive}>
      <span
        className={cn(
          "flex size-4 items-center justify-center rounded-[5px] transition-colors duration-140",
          sensitive ? "bg-solid text-on-solid" : "shadow-[inset_0_0_0_1.25px_currentColor]",
        )}
      >
        {sensitive && <CheckIcon className="size-3.5" strokeWidth={2} />}
      </span>
      Sensitive
    </Chip>
  </div>
);
