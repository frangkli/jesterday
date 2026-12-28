import { createFileRoute } from "@tanstack/react-router";

import { howPublishingGoes } from "#/server/posts/publisher.ts";

/** For whatever watches the server. Late posts are only told of, until there are too many. */
export const Route = createFileRoute("/health")({
  server: {
    handlers: {
      GET: async () => {
        const { isWell, late } = await howPublishingGoes();
        const words = late > 0 ? `ok, but ${late} late, see the log` : "ok";
        return isWell ? new Response(words) : new Response("Posts don’t go out", { status: 503 });
      },
    },
  },
});
