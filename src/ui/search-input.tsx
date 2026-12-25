import type { ComponentProps, ReactNode } from "react";

import { SmallCloseIcon, SmallSearchIcon } from "./icons.tsx";

interface SearchInputProps extends Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "className"
> {
  value?: string;
  onChange?: (value: string) => void;
  /** At the end while there is nothing to clear. */
  children?: ReactNode;
}

/** A field to look for something, with a way to empty it. */
export const SearchInput = ({ value, onChange, children, ...input }: SearchInputProps) => (
  <label className="relative flex h-9 w-full items-center text-ink-3 touch:h-10">
    <SmallSearchIcon className="pointer-events-none absolute left-3" />
    <input
      type="search"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint="search"
      {...input}
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
      className="h-full w-full rounded-lg bg-fill pr-10 pl-9 text-14 text-ink transition-[background-color,box-shadow] duration-140 outline-none focus:bg-raised focus:shadow-[inset_0_0_0_1px_var(--field-focus)] forced-colors:border touch:text-16 [&::-webkit-search-cancel-button]:hidden"
    />
    {value ? (
      <button
        type="button"
        aria-label="Clear"
        // The keyboard stays in the field.
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => onChange?.("")}
        className="press hit absolute! right-1 flex size-7 items-center justify-center rounded-[7px] text-ink-3 hover:bg-fill hover:text-ink"
      >
        <SmallCloseIcon />
      </button>
    ) : (
      children
    )}
  </label>
);
