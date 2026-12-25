import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { useLiveEvent } from "#/lib/live.ts";
import { SKIPPING } from "#/lib/local.ts";
import { readMe } from "#/lib/me.ts";
import { toast } from "#/ui/toast.ts";

/** Tells someone who has the page open that something of theirs just went out, wherever they are. */
export function useTellWentOut() {
  const client = useQueryClient();
  const router = useRouter();
  useLiveEvent(({ kind, id, authorId, repostOf }) => {
    // Skipping time tells it itself, and much of that went out long ago.
    if (kind !== "published" || client.isMutating({ mutationKey: SKIPPING }) > 0) return;
    const me = readMe(client)?.person;
    // The notifications show it as it happens.
    if (!me || authorId !== me.id || router.latestLocation.pathname === "/notifications") return;
    const postId = repostOf ?? id;
    if (!postId) return;
    toast(repostOf ? "Your repost just went out" : "Your post just went out", {
      label: "View",
      // A repost is of someone else's, and that address then finds the right name by itself.
      onClick: () =>
        void router.navigate({
          to: "/$handle/post/$postId",
          params: { handle: me.handle, postId },
        }),
    });
  });
}
