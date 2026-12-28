import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, type World } from "../../../test/world.ts";

let world: World;
let ann: string;
let bob: string;
let cat: string;
let root: string;

beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob, cat] = [
    await world.person("ann"),
    await world.person("bob"),
    await world.person("cat"),
  ];
  root = await world.post(ann, { text: "root" });
});

const reply = async (viewer: string, postId: string, text: string) =>
  (await world.as(viewer).posts.reply({ id: newId(), postId, text })).id;
/** Makes a reply this many hours older. */
const age = (id: string, hours: number) =>
  sql`UPDATE posts SET published_at = published_at - make_interval(hours => ${hours}) WHERE id = ${id}`.execute(
    world.db,
  );
type Sort = "relevant" | "recent" | "likes";
const texts = async (viewer: string | null, sort?: Sort) =>
  (await world.as(viewer).posts.replies({ id: root, sort })).items.map(
    ({ post, below, more }) =>
      [post, ...below].map((one) => ("gone" in one ? one.gone : one.parts[0]!.text)).join(" > ") +
      (more ? ` +${more}` : ""),
  );

describe("above a reply", () => {
  test("is the whole conversation, oldest first, with holes for what is gone", async () => {
    const one = await reply(bob, root, "one");
    const two = await reply(cat, one, "two");
    const three = await reply(ann, two, "three");
    const above = async (viewer: string | null, id: string) =>
      (await world.as(viewer).posts.get({ id })).above.map((post) =>
        "gone" in post ? post.gone : post.parts[0]!.text,
      );
    expect(await above(null, root)).toEqual([]);
    expect(await above(null, three)).toEqual(["root", "one", "two"]);
    await world.as(bob).posts.remove({ id: one });
    await world.db.insertInto("blocks").values({ blockerId: cat, blockedId: bob }).execute();
    expect(await above(bob, three)).toEqual(["root", "deleted", "blocked"]);
  });
});

describe("replies", () => {
  test("have the author’s answers under them, and say how many are left", async () => {
    const one = await reply(bob, root, "one");
    const answer = await reply(ann, one, "a1");
    await reply(ann, one, "another");
    await reply(cat, one, "side");
    const next = await reply(ann, answer, "a2");
    await reply(bob, next, "thanks");
    await reply(cat, root, "two");
    expect(await texts(null, "recent")).toEqual(["two", "one > a1 > a2 +3"]);
  });

  test("have your own answers under them, where the author has none", async () => {
    const [one, two] = [await reply(bob, root, "one"), await reply(bob, root, "two")];
    await reply(cat, one, "mine");
    await reply(cat, two, "mine too");
    await reply(ann, two, "a2");
    expect(await texts(cat, "recent")).toEqual(["two > a2 +1", "one > mine"]);
    expect(await texts(null, "recent")).toEqual(["two > a2 +1", "one +1"]);
  });

  test("a deleted one keeps its place while someone answered it", async () => {
    const [lost, silent] = [await reply(bob, root, "lost"), await reply(bob, root, "silent")];
    const side = await reply(cat, lost, "side");
    const answer = await reply(ann, lost, "a1");
    const second = await reply(ann, answer, "a2");
    await reply(cat, answer, "more");
    await world.as(bob).posts.remove({ id: lost });
    await world.as(bob).posts.remove({ id: silent });
    expect(await texts(null)).toEqual(["deleted > a1 > a2 +2"]);
    // The rest is where it was.
    const under = async (viewer: string | null, id: string) =>
      (await world.as(viewer).posts.replies({ id, sort: "recent" })).items.map(({ post }) => post);
    expect(await under(null, lost)).toMatchObject([{ id: answer }, { id: side }]);
    expect(await under(null, silent)).toEqual([]);

    await world.as(ann).posts.remove({ id: answer });
    expect(await texts(null)).toEqual(["deleted > a2 +2"]);
    // Whoever avoids all who answered has nothing to see there.
    await world.as(bob).people.mute({ id: cat, on: true });
    expect(await texts(bob)).toEqual(["deleted > a2"]);
    await world.as(ann).posts.remove({ id: second });
    expect(await texts(bob)).toEqual([]);
  });

  test("answers are found through several deleted ones", async () => {
    const one = await reply(bob, root, "one");
    const two = await reply(bob, one, "two");
    const three = await reply(cat, two, "three");
    await reply(ann, three, "four");
    for (const id of [one, two]) await world.as(bob).posts.remove({ id });
    expect(await texts(null)).toEqual(["deleted > three > four"]);
    await world.as(cat).posts.remove({ id: three });
    expect(await texts(null)).toEqual(["deleted > four"]);
  });

  test("still answer when the post itself was deleted", async () => {
    await reply(bob, root, "one");
    await world.as(ann).posts.remove({ id: root });
    await expect(world.as(cat).posts.get({ id: root })).rejects.toMatchObject({ code: "DELETED" });
    expect(await texts(cat)).toEqual(["one"]);
  });

  test("sort by time or by likes", async () => {
    const [old, middle, fresh] = [
      await reply(bob, root, "old"),
      await reply(cat, root, "middle"),
      await reply(bob, root, "fresh"),
    ];
    await age(old, 3);
    await age(middle, 2);
    await age(fresh, 1);
    await world.as(ann).posts.like({ id: middle, on: true });
    await world.as(cat).posts.like({ id: middle, on: true });
    await world.as(ann).posts.like({ id: old, on: true });
    expect(await texts(null, "recent")).toEqual(["fresh", "middle", "old"]);
    expect(await texts(null, "likes")).toEqual(["middle", "old", "fresh"]);
  });

  test("start with the author and people you follow, then weigh likes against age", async () => {
    const people = {
      friend: await world.person("friend"),
      liked: await world.person("liked"),
      stale: await world.person("stale"),
    };
    const ids = {
      friend: await reply(people.friend, root, "friend"),
      author: await reply(ann, root, "author"),
      liked: await reply(people.liked, root, "liked"),
      stale: await reply(people.stale, root, "stale"),
      fresh: await reply(cat, root, "fresh"),
    };
    await age(ids.friend, 100);
    await age(ids.author, 200);
    await age(ids.liked, 5);
    await age(ids.stale, 13);
    // One like is worth six hours: enough against five, not against thirteen.
    await world.as(ann).posts.like({ id: ids.liked, on: true });
    await world.as(ann).posts.like({ id: ids.stale, on: true });
    await world.db
      .insertInto("follows")
      .values({ followerId: bob, followedId: people.friend })
      .execute();
    expect(await texts(bob)).toEqual(["friend", "author", "liked", "fresh", "stale"]);
    expect(await texts(null)).toEqual(["author", "liked", "fresh", "stale", "friend"]);
  });

  test("leave out people who are muted or blocked, and what was deleted", async () => {
    await reply(bob, root, "from bob");
    await reply(cat, root, "from cat");
    const gone = await reply(ann, root, "gone");
    await world.as(ann).posts.remove({ id: gone });
    const eve = await world.person("eve");
    await world.db.insertInto("mutes").values({ muterId: eve, mutedId: bob }).execute();
    await world.db.insertInto("blocks").values({ blockerId: cat, blockedId: eve }).execute();
    expect(await texts(eve)).toEqual([]);
    expect(await texts(null, "recent")).toEqual(["from cat", "from bob"]);
  });

  test("to a post that waits: its author sees none, others see no post", async () => {
    const id = await world.post(ann, { waiting: true });
    expect(await world.as(ann).posts.replies({ id })).toEqual({ items: [], next: null, hidden: 0 });
    await expect(world.as(bob).posts.replies({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  test.each(["relevant", "recent", "likes"] as const)(
    "page through %s without repeats or gaps while others reply, like and delete",
    async (sort) => {
      const ids: string[] = [];
      for (let count = 0; count < 45; count++)
        ids.push(await world.post(bob, { parentId: root, rootId: root, text: `r${count}` }));
      // Many with the same time and the same likes, so only the id can tell them apart.
      await sql`UPDATE posts SET published_at = now() - interval '1 day' WHERE kind = 'reply'`.execute(
        world.db,
      );
      for (const id of ids.slice(0, 5)) await world.as(cat).posts.like({ id, on: true });
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await world.as(cat).posts.replies({ id: root, sort, cursor });
        seen.push(...page.items.map((item) => item.post.id));
        cursor = page.next ?? undefined;
        await reply(cat, root, "new");
        // The last one would jump to the top.
        await world.as(ann).posts.like({ id: ids[20]!, on: true });
        await world.as(cat).posts.like({ id: ids[20]!, on: true });
        // One that was shown loses its likes, and stays only because of its answer.
        if (seen.length > 20) continue;
        await reply(cat, seen[0]!, "why");
        await world.as(bob).posts.remove({ id: seen[0]! });
      } while (cursor);
      expect(seen).toHaveLength(45);
      expect(new Set(seen)).toEqual(new Set(ids));
    },
  );
});

describe("quotes, reposts and likes of a post", () => {
  test("page through, the latest first, without people you muted", async () => {
    const people = await Promise.all(Array.from({ length: 35 }, (_, n) => world.person(`fan${n}`)));
    await Promise.all(people.map((id) => world.as(id).posts.like({ id: root, on: true })));
    await sql`UPDATE likes SET created_at = now()`.execute(world.db);
    const first = await world.as(ann).posts.people({ id: root, what: "likes" });
    const second = await world
      .as(ann)
      .posts.people({ id: root, what: "likes", cursor: first.next! });
    expect([first.items.length, second.items.length, second.next]).toEqual([30, 5, null]);
    expect(new Set([...first.items, ...second.items].map((person) => person.id))).toEqual(
      new Set(people),
    );

    const quote = await world.post(bob, { text: "Look" });
    const muted = await world.post(cat, { text: "Muted" });
    await world.db
      .updateTable("posts")
      .set({ quoteId: root })
      .where("id", "in", [quote, muted])
      .execute();
    await world.db.insertInto("mutes").values({ muterId: ann, mutedId: cat }).execute();
    expect((await world.as(ann).posts.quotes({ id: root })).rows).toMatchObject([
      { kind: "post", key: quote, post: { quote: { id: root } } },
    ]);
    expect((await world.as(null).posts.quotes({ id: root })).rows).toHaveLength(2);
  });
});

test("a reply that was hidden is only there for those who ask", async () => {
  const [kept, rude] = [await reply(bob, root, "kept"), await reply(cat, root, "rude")];
  const nested = await reply(bob, kept, "nested");
  const ask = async (viewer: string | null, id: string, only?: "hidden") => {
    const page = await world.as(viewer).posts.replies({ id, only });
    return [page.items.map(({ post }) => post.id), page.hidden];
  };
  const { hideReply } = world.as(ann).posts;
  await hideReply({ id: rude, on: true });
  await hideReply({ id: nested, on: true });
  for (const viewer of [null, ann, bob, cat]) {
    expect(await ask(viewer, root)).toEqual([[kept], 1]);
    expect(await ask(viewer, root, "hidden")).toEqual([[rude], 1]);
    expect(await ask(viewer, kept)).toEqual([[], 1]);
  }
  const mine = async (viewer: string) =>
    (await world.as(viewer).posts.get({ id: rude })).post.mine.hidReply;
  expect([await mine(ann), await mine(bob), await mine(cat)]).toEqual([true, undefined, undefined]);

  await hideReply({ id: rude, on: false });
  expect(await ask(null, root)).toEqual([[rude, kept], 0]);
  // Only in your own conversation, and only what others wrote.
  const own = await reply(ann, root, "own");
  for (const [viewer, id] of [
    [bob, rude],
    [bob, nested],
    [ann, own],
    [ann, root],
  ] as const)
    await expect(world.as(viewer).posts.hideReply({ id, on: true })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
});
