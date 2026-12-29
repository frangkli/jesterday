import { Link, useNavigate } from "@tanstack/react-router";

import { SmallSearchIcon } from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";

/**
 * Leads to the search page, which has the real field. It looks like one, but it is a link: whoever
 * passes it with the Tab key stays where they are.
 */
export function SearchField() {
  const navigate = useNavigate();
  return (
    <Link
      to="/search"
      aria-keyshortcuts="/"
      // As soon as the mouse is down, like in a field.
      onMouseDown={(event) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
        // Or it would take the keyboard from the field on that page again.
        event.preventDefault();
        void navigate({ to: "/search" });
      }}
      className="flex h-9 w-full cursor-text items-center gap-2 rounded-lg bg-fill pr-2.5 pl-3 text-14 text-ink-3 select-none touch:h-10"
    >
      <SmallSearchIcon />
      Search
      <span aria-hidden className="ml-auto flex">
        <Kbd>/</Kbd>
      </span>
    </Link>
  );
}
