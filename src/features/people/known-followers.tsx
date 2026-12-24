import { Link } from "@tanstack/react-router";

import type { Profile } from "#/shared/contract.ts";
import { AvatarStack } from "#/ui/avatar.tsx";

const list = new Intl.ListFormat("en-US");

/** "Followed by Kofi Mensah, Dan Oyelaran and 5 others you follow" */
export function KnownFollowers({ handle, known }: Pick<Profile, "handle" | "known">) {
  const { people, total } = known;
  // One more is named rather than counted.
  const named = total <= people.length ? people : people.slice(0, 2);
  const names = named.map(({ name }) => name);
  const words =
    total === names.length ? list.format(names) : `${names.join(", ")} and ${total - 2} others`;
  return (
    <Link
      to="/$handle/known"
      params={{ handle }}
      className="mt-3 flex items-center gap-2 rounded-[3px] text-13 text-ink-3 hover:text-ink-2"
    >
      <AvatarStack people={people} />
      <span className="min-w-0 text-pretty wrap-anywhere">
        Followed by {words}
        {total > names.length && " you follow"}
      </span>
    </Link>
  );
}
