import { createFileRoute } from "@tanstack/react-router";
import { sql } from "kysely";
import { z } from "zod";

import { db } from "#/server/db.ts";
import { env } from "#/server/env.ts";
import { signInAs, signOut } from "#/server/local/session.ts";
import { skipDays } from "#/server/local/skip.ts";
import { mediaUrl } from "#/server/media/url.ts";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sign-in"), handle: z.string() }),
  z.object({ action: z.literal("sign-out") }),
  z.object({ action: z.literal("skip"), days: z.int().min(1).max(550) }),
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

/** Browsers leave out Sec-Fetch-Site on plain http, and then Origin has to do. */
function fromElsewhere({ headers }: Request) {
  const site = headers.get("sec-fetch-site");
  const origin = headers.get("origin");
  return site
    ? site !== "same-origin"
    : origin !== null && (!URL.canParse(origin) || new URL(origin).host !== headers.get("host"));
}

async function act(request: Request): Promise<Response> {
  if (fromElsewhere(request)) return refuse(403, "Only this site can do that.");
  const parsed = Action.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, z.prettifyError(parsed.error));
  const wish = parsed.data;

  const headers = new Headers();
  if (wish.action === "sign-in") {
    const person = await samplePeople()
      .where(sql`lower(handle)`, "=", wish.handle.toLowerCase())
      .executeTakeFirst();
    if (!person) return refuse(404, "There is no sample person with that handle.");
    headers.set("set-cookie", signInAs(person.id));
  } else if (wish.action === "sign-out") headers.set("set-cookie", signOut);
  else await skipDays(db(), wish.days);
  return Response.json({ ok: true }, { headers });
}

const off = () => new Response("Not found", { status: 404 });

/** Sample people and skipping time, for a developer's machine. Elsewhere this address does not exist. */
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
