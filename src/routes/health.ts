import { createFileRoute } from "@tanstack/react-router";
import { sql } from "kysely";

import { db } from "#/server/db.ts";

export const Route = createFileRoute("/health")({
  server: {
    handlers: {
      GET: async () => {
        await sql`SELECT 1`.execute(db());
        return new Response("ok");
      },
    },
  },
});
