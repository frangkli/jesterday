import { createFileRoute } from "@tanstack/react-router";

import { postPeople } from "#/features/post/activity.tsx";

export const Route = createFileRoute("/_app/$handle/post/$postId/_activity/reposts")(
  postPeople("reposts"),
);
