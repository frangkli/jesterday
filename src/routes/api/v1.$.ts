import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { onError, ORPCError } from "@orpc/server";
import { createFileRoute } from "@tanstack/react-router";

import { router } from "#/server/api/router.ts";

const handler = new OpenAPIHandler(router, {
  interceptors: [
    onError((error) => {
      if (!(error instanceof ORPCError) || error.status >= 500) console.error("[api]", error);
    }),
  ],
});

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { response } = await handler.handle(request, {
          prefix: "/api/v1",
          context: { headers: request.headers },
        });
        return response ?? Response.json({ message: "No such address." }, { status: 404 });
      },
    },
  },
});
