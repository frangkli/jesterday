import { createFileRoute } from "@tanstack/react-router";

import { typeOf } from "#/server/media/file.ts";
import { storage } from "#/server/media/storage.ts";

function serve({ request, params: { key } }: { request: Request; params: { key: string } }) {
  const type = typeOf(key);
  return type ? storage().serve(key, type, request) : new Response("Not found", { status: 404 });
}

export const Route = createFileRoute("/media/$key")({
  server: { handlers: { GET: serve, HEAD: serve } },
});
