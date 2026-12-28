import { createFileRoute } from "@tanstack/react-router";
import { sql } from "kysely";
import { z } from "zod";

import { db } from "#/server/db.ts";
import { env } from "#/server/env.ts";
import { fromElsewhere } from "#/server/http.ts";
import { signInAs, signInAsNewcomer, signOut } from "#/server/local/session.ts";
import { mediaUrl } from "#/server/media/url.ts";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sign-in"), handle: z.string() }),
  z.object({ action: z.literal("newcomer") }),
  z.object({ action: z.literal("sign-out") }),
]);

const samplePeople = () =>
  db()
    .selectFrom("users")
    .select(["id", "handle", "name", "avatar"])
    .where("sample", "=", true)
    // Most sample people only read. Nobody wants to pick from hundreds.
    .where("posts", ">", 0)
    .orderBy("createdAt")
    .orderBy("id");

const refuse = (status: number, message: string) => Response.json({ message }, { status });

const answer = (cookies: string[]) =>
  Response.json({ ok: true }, { headers: cookies.map((cookie) => ["set-cookie", cookie]) });

async function act(request: Request): Promise<Response> {
  if (fromElsewhere(request)) return refuse(403, "Only this site can do that.");
  const parsed = Action.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, z.prettifyError(parsed.error));
  const wish = parsed.data;
  switch (wish.action) {
    case "sign-in": {
      const person = await samplePeople()
        .where(sql`lower(handle)`, "=", wish.handle.toLowerCase())
        .executeTakeFirst();
      return person
        ? answer([signInAs(person.id)])
        : refuse(404, "There is no sample person with that handle.");
    }
    case "newcomer":
      return answer(signInAsNewcomer());
    case "sign-out":
      return answer(signOut);
  }
}

const off = () => new Response("Not found", { status: 404 });

/** Sample people, for a developer's machine. Elsewhere this address does not exist. */
export const Route = createFileRoute("/api/local")({
  server: {
    handlers: {
      GET: async () => {
        if (!env().LOCAL_TOOLS) return off();
        const people = await samplePeople().execute();
        return Response.json(
          people.map(({ id, handle, name, avatar }) => ({
            id,
            handle,
            name,
            avatar: mediaUrl(avatar),
          })),
        );
      },
      POST: ({ request }) => (env().LOCAL_TOOLS ? act(request) : off()),
    },
  },
});
