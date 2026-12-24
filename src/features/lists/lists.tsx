import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { plural } from "#/lib/plural.ts";
import { listsQuery } from "#/lib/queries.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { PinIcon } from "#/ui/icons.tsx";

export function Lists() {
  const { data: lists } = useSuspenseQuery(listsQuery);
  return (
    <>
      <TitleHeader title="Lists" />
      {lists.length === 0 && (
        <Empty title="No lists yet">
          A list is a feed of a few people you choose. Pin one and it sits beside your home feed.
        </Empty>
      )}
      <ul className="pt-2 max-tablet:px-2">
        {lists.map(({ id, name, description, members, mine }) => (
          <li key={id}>
            <Link
              to="/lists/$listId"
              params={{ listId: id }}
              className="press -mx-2 flex items-center gap-4 rounded-lg px-2 py-2.5 hover:bg-fill active:scale-100! max-tablet:mx-0"
            >
              <span className="min-w-0 grow">
                <span className="block truncate text-15 font-medium">{name}</span>
                {description && (
                  <span className="block truncate text-14 text-ink-2">{description}</span>
                )}
              </span>
              {mine.pinned && <PinIcon role="img" aria-label="Pinned" className="text-ink-3" />}
              <span className="shrink-0 text-13 text-ink-3">
                {plural(members, "person", "people")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
