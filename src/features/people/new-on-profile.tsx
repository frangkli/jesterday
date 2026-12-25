import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { goToTop, NewButton } from "#/features/feed/new-posts.tsx";
import { useLiveEvent } from "#/lib/live.ts";
import { personFeedQuery, profileQuery } from "#/lib/queries.ts";
import type { Profile } from "#/shared/contract.ts";

/** What someone's own page doesn't show yet waits behind a button, as new posts do in a feed. */
export function NewOnProfile({ profile }: { profile: Profile }) {
  const { id, handle } = profile;
  const client = useQueryClient();
  const query = personFeedQuery(handle, "posts");
  const { dataUpdatedAt } = useInfiniteQuery({ ...query, enabled: false });
  const [times, setTimes] = useState<number[]>([]);
  // The page can also have been fetched again since.
  const count = times.filter((time) => time > dataUpdatedAt).length;
  useLiveEvent(({ kind, authorId, repostOf }) => {
    if (kind !== "published" || authorId !== id || repostOf) return;
    setTimes((earlier) => [...earlier, Date.now()]);
    void client.invalidateQueries({ queryKey: profileQuery(handle).queryKey });
  });
  const show = () => {
    goToTop();
    void client.refetchQueries({ queryKey: query.queryKey });
  };
  return (
    <NewButton
      count={count}
      people={[profile]}
      what={count === 1 ? "post" : "posts"}
      onPress={show}
    />
  );
}
