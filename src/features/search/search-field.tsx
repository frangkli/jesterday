import { useRouter } from "@tanstack/react-router";

import { Kbd } from "#/ui/kbd.tsx";
import { SearchInput } from "#/ui/search-input.tsx";

/** Leads to the search page, which has a field of its own. */
export function SearchField() {
  const router = useRouter();
  return (
    <SearchInput
      data-search
      placeholder="Search"
      onFocus={() => void router.navigate({ to: "/search" })}
      onPointerEnter={() => void router.preloadRoute({ to: "/search" })}
    >
      <Kbd className="absolute right-2.5">/</Kbd>
    </SearchInput>
  );
}
