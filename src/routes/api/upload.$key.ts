import { createFileRoute } from "@tanstack/react-router";

import { typeOf } from "#/server/media/file.ts";
import { allowedBytes, BadUpload, receive } from "#/server/media/folder.ts";

const answer = (status: number, message: string) => Response.json({ message }, { status });

/** Takes uploads when files are kept in a folder. A bucket takes them itself. */
export const Route = createFileRoute("/api/upload/$key")({
  server: {
    handlers: {
      PUT: async ({ request, params: { key } }) => {
        const type = typeOf(key);
        const bytes = allowedBytes(key, new URL(request.url));
        if (!type || bytes === null) return answer(403, "This upload address is no longer valid.");
        if (!request.body) return answer(400, "The file is empty.");
        try {
          await receive(key, { type, bytes }, request.body);
        } catch (error) {
          if (error instanceof BadUpload) return answer(400, error.message);
          throw error;
        }
        return new Response(null, { status: 204 });
      },
    },
  },
});
