import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { useMe } from "#/lib/me.ts";

/** With another handle, your pages have another address. Moves along when one of them is open. */
export function useOwnAddress() {
  const router = useRouter();
  const handle = useMe().person?.handle;
  const last = useRef(handle);
  useEffect(() => {
    const before = last.current;
    last.current = handle;
    if (!before || !handle || before === handle) return;
    const [, first, ...rest] = router.latestLocation.pathname.split("/");
    if (first === before)
      void router.navigate({ href: `/${[handle, ...rest].join("/")}`, replace: true });
  }, [handle, router]);
}
