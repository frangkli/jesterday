import { useRouter } from "@tanstack/react-router";
import { type KeyboardEvent, useState } from "react";

import { SmallCloseIcon, SmallSearchIcon } from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";

interface SearchFieldProps {
  value?: string;
  onChange?: (value: string) => void;
  /** Runs when you're done typing, to remember what you looked for. */
  onSubmit?: () => void;
  /** Escape in an empty field. */
  onLeave?: () => void;
  autoFocus?: boolean;
}

/** On its own it leads to the search page. Given a value, it is the search page's field. */
export function SearchField({ value, onChange, onSubmit, onLeave, autoFocus }: SearchFieldProps) {
  const router = useRouter();
  const [focused, setFocused] = useState(autoFocus ?? false);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!onChange) return;
    if (event.key === "Enter") onSubmit?.();
    if (event.key === "Escape") {
      event.preventDefault();
      if (value) onChange("");
      else onLeave?.();
    }
  };

  return (
    <label className="relative flex h-full w-full items-center text-ink-3">
      <SmallSearchIcon className="pointer-events-none absolute left-3" />
      <input
        type="search"
        data-search
        value={value}
        placeholder="Search"
        autoFocus={autoFocus}
        onFocus={() => {
          setFocused(true);
          if (!onChange) void router.navigate({ to: "/search" });
        }}
        onPointerEnter={() => {
          if (!onChange) void router.preloadRoute({ to: "/search" });
        }}
        onBlur={() => setFocused(false)}
        onChange={(event) => onChange?.(event.target.value)}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-lg bg-fill pr-10 pl-9 text-14 text-ink transition-[background-color,box-shadow] duration-140 outline-none focus:bg-raised focus:shadow-[inset_0_0_0_1px_var(--field-focus)] max-tablet:text-16 [&::-webkit-search-cancel-button]:hidden"
      />
      {!focused && !value && <Kbd className="absolute right-2.5 max-tablet:hidden">/</Kbd>}
      {value && onChange && (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => onChange("")}
          className="press hit absolute! right-1 flex size-7 items-center justify-center rounded-[7px] text-ink-3 hover:bg-fill hover:text-ink"
        >
          <SmallCloseIcon />
        </button>
      )}
    </label>
  );
}
