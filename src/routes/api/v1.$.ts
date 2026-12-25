import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { onError, ORPCError } from "@orpc/server";
import { BodyLimitPlugin } from "@orpc/server/fetch";
import { createFileRoute } from "@tanstack/react-router";

import { router } from "#/server/api/router.ts";
import { fromElsewhere } from "#/server/http.ts";

/** A long thread as a draft is about half of this. Files don't come this way. */
const MAX_BODY = 2_000_000;

const handler = new OpenAPIHandler(router, {
  plugins: [new BodyLimitPlugin({ maxBodySize: MAX_BODY })],
  interceptors: [
    onError((error) => {
      if (!(error instanceof ORPCError) || error.status >= 500) console.error("[api]", error);
    }),
  ],
});

/** The server has a kind of request of its own, which the size limit above can't copy. */
function plain({ url, method, headers, body, signal }: Request) {
  // Browsers' types don't know `duplex`, which Node wants for a body that is still arriving.
  const init: RequestInit & { duplex: "half" } = { method, headers, body, signal, duplex: "half" };
  return new Request(url, init);
}

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        // A browser sends the cookie along whoever asks. A phone shows who it is by itself.
        const isRead = request.method === "GET" || request.method === "HEAD";
        if (!isRead && !request.headers.has("authorization") && fromElsewhere(request))
          return Response.json({ message: "Only this site can do that." }, { status: 403 });
        const { response } = await handler.handle(plain(request), {
          prefix: "/api/v1",
          context: { headers: request.headers },
        });
        return response ?? Response.json({ message: "No such address." }, { status: 404 });
      },
    },
  },
});
