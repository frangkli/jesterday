import { createFileRoute } from "@tanstack/react-router";

import { isPublishing } from "#/server/posts/publisher.ts";

export const Route = createFileRoute("/health")({
  server: {
    handlers: {
      GET: async () =>
        (await isPublishing())
          ? new Response("ok")
          : new Response("Posts are not going out", { status: 503 }),
    },
  },
});
