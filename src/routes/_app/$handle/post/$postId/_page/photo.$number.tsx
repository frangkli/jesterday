import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { photosOf, useLightbox } from "#/features/feed/lightbox.tsx";
import { isGone } from "#/lib/cache.ts";
import { orNotFound } from "#/lib/load.ts";
import { postQuery } from "#/lib/queries.ts";

/**
 * A photo by its own address, from a link or after a reload. Opened from a page, a photo lies over
 * that page and only borrows this address, see lightbox.tsx.
 */
export const Route = createFileRoute("/_app/$handle/post/$postId/_page/photo/$number")({
  loader: async ({ context: { queryClient }, params: { handle, postId, number } }) => {
    const { post } = await orNotFound(queryClient.ensureQueryData(postQuery(postId)));
    if (!photosOf(post)[Number(number) - 1]) throw notFound();
    // Whoever follows a link to it has not been asked yet.
    if (post.sensitive)
      throw redirect({ to: "/$handle/post/$postId", params: { handle, postId }, replace: true });
  },
  component: Photo,
});

function Photo() {
  const { handle, postId, number } = Route.useParams();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(postQuery(postId));
  const lightbox = useLightbox();

  const open = useEffectEvent(() => {
    const photo = isGone(data.post) ? undefined : photosOf(data.post)[Number(number) - 1];
    if (!photo) return;
    lightbox.open({
      post: data.post,
      photo: photo.id,
      route: {
        onStep: (next) =>
          void navigate({
            to: "/$handle/post/$postId/photo/$number",
            params: { handle, postId, number: String(next) },
            replace: true,
            resetScroll: false,
          }),
        onClose: () =>
          void navigate({
            to: "/$handle/post/$postId",
            params: { handle, postId },
            replace: true,
            resetScroll: false,
          }),
      },
    });
  });
  const close = useEffectEvent(() => lightbox.close());
  useEffect(() => {
    open();
    return () => close();
  }, []);
  return null;
}
