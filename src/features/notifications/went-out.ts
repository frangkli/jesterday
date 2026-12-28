import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { plainWords } from "#/features/feed/words.ts";
import { isGone } from "#/lib/cache.ts";
import { useLiveEvent } from "#/lib/live.ts";
import { readMe } from "#/lib/me.ts";
import { scheduledQuery } from "#/lib/queries.ts";
import type { ScheduledItem } from "#/shared/contract.ts";
import { useClock } from "#/state/clock.ts";
import { toast, toastWait } from "#/ui/toast.ts";

function wordsOf({ what, post }: ScheduledItem) {
  if (isGone(post)) return "";
  const [first] = post.parts;
  return what === "repost"
    ? `Repost of ${post.author.name}`
    : first && plainWords(first.text, first.media);
}

/** Tells someone who has the page open that something of theirs just went out, wherever they are. */
export function useTellWentOut() {
  const client = useQueryClient();
  const router = useRouter();
  const { timeZone } = useClock();
  useLiveEvent(({ kind, id, authorId, repostOf }) => {
    if (kind !== "published") return;
    const me = readMe(client)?.person;
    // The notifications show it as it happens.
    if (!me || authorId !== me.id || router.latestLocation.pathname === "/notifications") return;
    const postId = repostOf ?? id;
    if (!postId) return;
    const title = repostOf ? "Your repost just went out" : "Your post just went out";
    const action = {
      label: "View",
      // A repost is of someone else's, and that address then finds the right name by itself.
      onClick: () =>
        void router.navigate({
          to: "/$handle/post/$postId",
          params: { handle: me.handle, postId },
        }),
    };
    // It is still among those that wait until they are fetched again.
    const item = client.getQueryData(scheduledQuery.queryKey)?.find((one) => one.id === id);
    if (!item) return toast(title, action);
    const now = new Date();
    toastWait(
      title,
      {
        words: wordsOf(item) || title,
        writtenAt: new Date(item.writtenAt),
        dueAt: now,
        isOver: true,
        clock: { now, timeZone },
      },
      action,
    );
  });
}
