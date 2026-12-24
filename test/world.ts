import { connect } from "#/server/db.ts";
import type { StoredPart } from "#/server/posts/parts.ts";
import { newId } from "#/shared/id.ts";

import { createDatabase } from "./database.ts";

/** A fresh database, with short ways to put people and posts in it. */
export async function createWorld() {
  const { url, drop } = await createDatabase();
  const db = connect(url);

  return {
    db,
    url,
    async end() {
      await db.destroy();
      await drop();
    },

    async person(handle: string) {
      const id = newId();
      await db.insertInto("users").values({ id, handle, name: handle }).execute();
      return id;
    },

    /** Already out, unless `waiting`. Skips every rule and every counter. */
    async post(
      authorId: string,
      {
        text = "Hello",
        waiting = false,
        ...more
      }: { text?: string; waiting?: boolean; parentId?: string; rootId?: string } = {},
    ) {
      const id = newId();
      const part: StoredPart = { text, media: [], poll: null, link: null };
      await db
        .insertInto("posts")
        .values({
          id,
          authorId,
          kind: more.parentId ? "reply" : "post",
          parts: JSON.stringify([part]),
          dueAt: new Date(Date.now() + (waiting ? 1 : -1) * 30 * 86_400_000),
          publishedAt: waiting ? null : new Date(),
          ...more,
        })
        .execute();
      return id;
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
