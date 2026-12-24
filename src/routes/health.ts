import { createFileRoute } from "@tanstack/react-router";
import { sql } from "kysely";

import { db } from "#/server/db.ts";
import { isPublishing } from "#/server/posts/publisher.ts";

export const Route = createFileRoute("/health")({
  server: {
    handlers: {
      GET: async () => {
        await sql`SELECT 1`.execute(db());
        return isPublishing()
          ? new Response("ok")
          : new Response("Posts are not going out", { status: 503 });
      },
    },
  },
});
