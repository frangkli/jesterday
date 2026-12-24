import { useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import { useMe } from "#/lib/me.ts";

/** Puts what is unread in the title of the tab, and tells a screen reader which page has opened. */
export function TabTitle() {
  const { unread } = useMe();
  const title = useRouterState({
    select: ({ matches }) =>
      matches
        .flatMap(({ meta = [] }) => meta.flatMap((tag) => (tag && "title" in tag ? tag.title : [])))
        .at(-1),
  });
  useEffect(() => {
    if (title) document.title = unread > 0 ? `(${unread}) ${title}` : title;
  }, [title, unread]);
  return (
    <p role="status" className="sr-only">
      {title}
    </p>
  );
}
