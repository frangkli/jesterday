import { setTimeout } from "node:timers/promises";

import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";
import { DUE_MESSAGES } from "#/shared/schedule.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";
import { refreshLink } from "../media/link.ts";
import { toJson } from "./parts.ts";
import { publishDue } from "./publish.ts";
import { SLICE, tellSome } from "./tell.ts";

// The real one goes and looks at the page.
vi.mock("../media/link.ts", () => ({ refreshLink: vi.fn<() => void>() }));

let world: World;
let ann: string;
let bob: string;
let cat: string;

beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());
beforeEach(async () => {
  await world.db.deleteFrom("users").execute();
  [ann, bob, cat] = [
    await world.person("ann"),
    await world.person("Bob"),
    await world.person("cat"),
  ];
  await world.heard();
});

type NewPost = Parameters<ReturnType<World["as"]>["posts"]["schedule"]>[0];
const write = (more: Partial<NewPost> = {}): NewPost => ({
  id: newId(),
  parts: [{ text: "Hello" }],
  dueAt: inDays(30),
  ...more,
});

const TEA = "https://example.com/tea";
/**
 * As the database has it since December 2026. Posts wait up to 18 months, so all of this has to stay
 * readable. Add what gets stored later, and change nothing that is here.
 */
const STORED_IN_2026 = {
  parts: [
    {
      text: "Look",
      media: [
        {
          id: "mxo3byrjp64llpez",
          kind: "image",
          key: "door.jpg",
          smallKey: "door-small.webp",
          width: 1440,
          height: 960,
          seconds: null,
          alt: "A door",
          color: "#877c6f",
        },
      ],
      poll: null,
      link: null,
    },
    { text: "Tea?", media: [], poll: { options: ["Yes", "No"], minutes: 1440 }, link: null },
    { text: `How to: ${TEA}`, media: [], poll: null, link: TEA },
  ],
  card: { url: TEA, site: "example.com", title: "Tea", description: "Hot", image: null },
};

test("a post that was written long ago goes out and can be read", async () => {
  const id = await world.post(ann, { waiting: true });
  const [parts, card] = [toJson(STORED_IN_2026.parts), toJson(STORED_IN_2026.card)];
  await world.db.updateTable("posts").set({ parts }).where("id", "=", id).execute();
  await world.db.insertInto("linkCards").values({ url: TEA, card }).execute();
  await world.publish();
  const { rows } = await world.as(null).feeds.list({ name: "for-you" });
  expect(rows).toMatchObject([
    {
      post: {
        parts: [
          { text: "Look", media: [{ url: "/media/door.jpg", alt: "A door", color: "#877c6f" }] },
          { poll: { options: [{ label: "Yes" }, { label: "No" }], minutes: 1440 } },
          { link: { title: "Tea", description: "Hot" } },
        ],
      },
    },
  ]);
});

describe("the life of a scheduled post", () => {
  test("waits in silence, then goes out with everything it sets off", async () => {
    const quoted = await world.post(bob, { text: "The original" });
    const photo = await world.upload(ann);
    const scheduled = await world.as(ann).posts.schedule(
      write({
        parts: [
          { text: "Look @cat and @bob, #Maths is fun ", media: [{ id: photo.id, alt: "A cat" }] },
          { text: "More at example.com/a and https://example.com/b #maths" },
          { text: "Which?", poll: { options: ["Yes", "No"], minutes: 60 } },
        ],
        quoteId: quoted,
        tagged: [cat],
      }),
    );
    expect(scheduled).toMatchObject({
      what: "post",
      post: {
        publishedAt: null,
        quote: { id: quoted, parts: [{ text: "The original" }] },
        tagged: [{ handle: "cat" }],
        parts: [
          { text: "Look @cat and @bob, #Maths is fun", media: [{ id: photo.id, alt: "A cat" }] },
          { poll: null },
          { poll: { closesAt: null, total: 0 } },
        ],
      },
    });
    expect(await world.as(ann).scheduled.list()).toEqual([scheduled]);

    // Until then: nothing for anyone else.
    expect(await world.heard()).toEqual([{ kind: "scheduled", to: ann }]);
    expect(await world.told()).toEqual([]);
    expect(await publishDue(world.db)).toBe(0);
    await expect(world.as(bob).posts.get({ id: scheduled.id })).rejects.toThrow("doesn’t exist");
    expect((await world.as(bob).posts.get({ id: quoted })).post.counts.quotes).toBe(0);
    await world.expectRightCounts();

    expect(await world.publish()).toBe(1);
    expect(refreshLink).toHaveBeenCalledExactlyOnceWith(world.db, "https://example.com/b");
    const { post } = await world.as(bob).posts.get({ id: scheduled.id });
    expect(post).toMatchObject({ author: { handle: "ann" }, tagged: [{ handle: "cat" }] });
    expect(Date.now() - Date.parse(post.publishedAt!)).toBeLessThan(5000);
    expect(Date.parse(post.parts[2]!.poll!.closesAt!)).toBe(
      Date.parse(post.publishedAt!) + 3_600_000,
    );
    expect((await world.as(bob).posts.get({ id: quoted })).post.counts.quotes).toBe(1);
    // Bob is quoted and mentioned, and cat mentioned and tagged. Each hears of the post once.
    expect(await world.told()).toEqual([
      "Bob: quote by ann",
      "ann: published",
      "cat: mention by ann",
    ]);
    expect(await world.db.selectFrom("hashtags").select(["tag", "shownAs"]).execute()).toEqual([
      { tag: "maths", shownAs: "Maths" },
    ]);
    const heard = await world.heard();
    expect(heard).toContainEqual({ kind: "published", id: scheduled.id, authorId: ann });
    expect(heard).toContainEqual({
      kind: "counts",
      id: quoted,
      counts: { replies: 0, reposts: 0, quotes: 1, likes: 0 },
    });
    expect(heard.flatMap((event) => (event.kind === "inbox" ? event.to : [])).toSorted()).toEqual(
      [ann, bob, cat].toSorted(),
    );
    expect(await world.as(ann).scheduled.list()).toEqual([]);
    await world.expectRightCounts();

    expect(await world.publish()).toBe(0);
    expect(await world.heard()).toEqual([]);
  });

  test("is found by search only once it is out", async () => {
    await world.as(ann).posts.schedule(write({ parts: [{ text: "A walrus" }, { text: "sings" }] }));
    const found = async () => {
      const rows = await world.db
        .selectFrom("posts")
        .select("id")
        .where(sql<boolean>`search @@ websearch_to_tsquery('plain', 'walrus sings')`)
        .execute();
      return rows.length;
    };
    expect(await found()).toBe(0);
    await world.publish();
    expect(await found()).toBe(1);
  });

  test("goes out without the quoted post when that was deleted meanwhile", async () => {
    const quoted = await world.post(bob);
    const { id } = await world.as(ann).posts.schedule(write({ quoteId: quoted }));
    await world.as(bob).posts.remove({ id: quoted });
    await world.publish();
    const { post } = await world.as(cat).posts.get({ id });
    expect(post.quote).toEqual({ id: quoted, gone: "deleted" });
    expect(await world.told()).toEqual(["ann: published"]);
  });

  test("is published once by many at the same time", async () => {
    for (let count = 0; count < 30; count++) await world.as(ann).posts.schedule(write());
    await world.db
      .updateTable("posts")
      .set({ dueAt: new Date(0) })
      .execute();
    const batches = await Promise.all(Array.from({ length: 8 }, () => publishDue(world.db, 7)));
    let total = batches.reduce((sum, count) => sum + count, 0);
    for (let count; (count = await publishDue(world.db, 7)) > 0;) total += count;
    expect(total).toBe(30);
    expect(await world.told()).toHaveLength(30);
    expect(
      (await world.heard()).filter((event) => event.kind === "published").map((event) => event.id),
    ).toHaveLength(30);
    await world.expectRightCounts();
  });
});

test("a post that can’t go out does not hold up the others, and is tried again", async () => {
  const [bad, good] = [write(), write()];
  for (const post of [bad, good]) await world.as(ann).posts.schedule(post);
  await sql`
    CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      RAISE EXCEPTION 'broken';
    END $$`.execute(world.db);
  await sql`
    CREATE TRIGGER refuse BEFORE UPDATE OF published_at ON posts
    FOR EACH ROW WHEN (NEW.id = ${sql.lit(bad.id)}) EXECUTE FUNCTION refuse()`.execute(world.db);
  const complaints = vi.spyOn(console, "error").mockReturnValue();
  await world.publish();
  await sql`DROP FUNCTION refuse CASCADE`.execute(world.db);
  expect(await world.told()).toEqual(["ann: published"]);
  expect(complaints).toHaveBeenLastCalledWith(expect.stringContaining(bad.id));
  complaints.mockRestore();

  expect(await publishDue(world.db)).toBe(0);
  vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 61_000);
  expect(await publishDue(world.db)).toBe(1);
  expect(await world.told()).toEqual(["ann: published", "ann: published"]);
  await world.expectRightCounts();
});

test("two processes at once put no post behind a moment that a feed already covers", async () => {
  const [first, second] = [write({ dueAt: inDays(8) }), write({ dueAt: inDays(9) })];
  // Two authors, because the number of posts of one is changed by one process at a time.
  await world.as(ann).posts.schedule(first);
  await world.as(bob).posts.schedule(second);
  // The first one has its moment, and then takes a while.
  await sql`
    CREATE FUNCTION wait() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      PERFORM pg_sleep(0.5);
      RETURN NEW;
    END $$`.execute(world.db);
  await sql`
    CREATE TRIGGER wait BEFORE UPDATE OF published_at ON posts
    FOR EACH ROW WHEN (NEW.id = ${sql.lit(first.id)}) EXECUTE FUNCTION wait()`.execute(world.db);
  await sql`UPDATE posts SET due_at = due_at - interval '30 days'`.execute(world.db);
  const slow = publishDue(world.db, 1);
  await setTimeout(200);
  await publishDue(world.db, 1);
  const { asOf, rows } = await world.as(cat).feeds.list({ name: "for-you" });
  await slow;
  await sql`DROP FUNCTION wait CASCADE`.execute(world.db);
  const { count } = await world.as(cat).feeds.fresh({ name: "for-you", since: asOf });
  expect(rows.length + count).toBe(2);
});

describe("very many who asked to be told", () => {
  const many = 2 * SLICE + 5;
  const listen = () =>
    sql`
      WITH fan AS (
        INSERT INTO users (id, handle, name)
        SELECT 'fan' || n, 'fan' || n, 'Fan' FROM generate_series(1, ${many}) n RETURNING id
      )
      INSERT INTO follows (follower_id, followed_id, notified) SELECT id, ${ann}, true FROM fan`.execute(
      world.db,
    );
  const told = async (kind: string) => {
    const { rows } = await sql<{ times: number; people: number }>`
      SELECT count(*)::int AS times, count(DISTINCT user_id)::int AS people
      FROM notifications WHERE kind = ${kind}`.execute(world.db);
    return rows[0];
  };

  test("hear of a post once each, after it is out, from any number of processes", async () => {
    await listen();
    await world.as(ann).posts.schedule(write({ parts: [{ text: "Hello @fan7" }] }));
    await world.db.updateTable("posts").set({ dueAt: new Date() }).execute();
    expect(await publishDue(world.db)).toBe(1);
    expect(await world.told()).toEqual(["ann: published", "fan7: mention by ann"]);

    // One of them breaks down in the middle of a slice.
    const complaints = vi.spyOn(console, "error").mockReturnValue();
    await sql`
      CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        RAISE EXCEPTION 'broken';
      END $$`.execute(world.db);
    await sql`
      CREATE TRIGGER refuse BEFORE INSERT ON notifications
      FOR EACH ROW WHEN (NEW.user_id = 'fan500') EXECUTE FUNCTION refuse()`.execute(world.db);
    while (await tellSome(world.db));
    const { times } = (await told("post"))!;
    expect(times % SLICE).toBe(0);
    expect(times).toBeLessThan(many);
    expect(complaints).toHaveBeenCalledOnce();
    complaints.mockRestore();
    await sql`DROP FUNCTION refuse CASCADE`.execute(world.db);

    vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 61_000);
    const tell = async () => {
      while (await tellSome(world.db));
    };
    await Promise.all([tell(), tell(), tell()]);
    await tell();
    expect(await told("post")).toEqual({ times: many - 1, people: many - 1 });
  });

  test("hear nothing of a post that is deleted meanwhile", async () => {
    await listen();
    const { id } = await world.as(ann).posts.schedule(write());
    await world.db.updateTable("posts").set({ dueAt: new Date() }).execute();
    await publishDue(world.db);
    await tellSome(world.db);
    await Promise.all([tellSome(world.db), world.as(ann).posts.remove({ id })]);
    while (await tellSome(world.db));
    expect(await world.told()).toEqual([]);
  });

  test("do not hold up a few others", async () => {
    await listen();
    await world.as(cat).people.follow({ id: bob, on: true });
    await world.as(cat).people.notify({ id: bob, on: true });
    await world.as(ann).posts.schedule(write());
    await world.as(bob).posts.schedule(write());
    await world.db.updateTable("posts").set({ dueAt: new Date() }).execute();
    await publishDue(world.db);
    await tellSome(world.db);
    await tellSome(world.db);
    expect(await world.told()).toContain("cat: post by Bob");
  });
});

describe("a poll", () => {
  test("ends once, for its author and everyone who voted", async () => {
    const { id } = await world
      .as(ann)
      .posts.schedule(
        write({ parts: [{ text: "Which?", poll: { options: ["Yes", "No"], minutes: 5 } }] }),
      );
    await world.publish();
    await world.as(bob).posts.vote({ id, choice: 1 });
    await world.as(cat).posts.vote({ id, choice: 1 });
    await world.db.insertInto("mutes").values({ muterId: cat, mutedId: ann }).execute();
    await world.publish();
    expect(await world.told()).toEqual(["ann: published"]);

    await world.db.updateTable("posts").set({ pollClosesAt: new Date() }).execute();
    await Promise.all([world.publish(), world.publish(), world.publish()]);
    expect(await world.told()).toEqual(["Bob: poll by ann", "ann: poll", "ann: published"]);
    expect((await world.heard()).filter((event) => event.kind === "inbox")).toHaveLength(3);
  });
});

describe("scheduling", () => {
  const schedule = (more: Partial<NewPost> = {}) => world.as(ann).posts.schedule(write(more));

  test("the same request twice saves one post", async () => {
    const post = write({ parts: [{ text: "Once", media: [await world.upload(ann)] }] });
    const [first, second] = await Promise.all([
      world.as(ann).posts.schedule(post),
      world.as(ann).posts.schedule(post),
    ]);
    expect(second).toEqual(first);
    // Even much later, when the answer to a slow request was lost.
    expect(await world.as(ann).posts.schedule({ ...post, dueAt: inDays(1) })).toEqual(first);
    expect(await world.as(ann).scheduled.list()).toHaveLength(1);
  });

  test("checks the date with some slack", async () => {
    await expect(schedule({ dueAt: inDays(6.9) })).rejects.toMatchObject({
      code: "TOO_SOON",
      defined: true,
      message: DUE_MESSAGES.TOO_SOON,
    });
    await expect(schedule({ dueAt: inDays(600) })).rejects.toMatchObject({
      code: "TOO_FAR",
      defined: true,
    });
    await world.as(ann).posts.schedule(write({ dueAt: inDays(7 - 1 / 24 / 60) }));
  });

  test("stops at the limit, also from two tabs", async () => {
    const waiting = { authorId: ann, kind: "post" as const, dueAt: inDays(30) };
    await world.db
      .insertInto("posts")
      .values(Array.from({ length: 499 }, () => Object.assign({ id: newId() }, waiting)))
      .execute();
    const results = await Promise.allSettled([
      world.as(ann).posts.schedule(write()),
      world.as(ann).posts.schedule(write()),
    ]);
    expect(results.map((result) => result.status).toSorted()).toEqual(["fulfilled", "rejected"]);
    await expect(schedule()).rejects.toMatchObject({ code: "TOO_MANY", defined: true });
    await world.as(bob).posts.schedule(write());
  });

  test("checks the text of every part", async () => {
    // The last two are blank too: a Hangul filler, and a braille cell without dots.
    for (const text of ["", " \n", "\u200B\u2060", "\u3164", "\u2800"])
      await expect(schedule({ parts: [{ text }] })).rejects.toThrow("Write something first.");
    await expect(schedule({ parts: [{ text: "ok" }, { text: "a".repeat(281) }] })).rejects.toThrow(
      "280",
    );
    await expect(schedule({ parts: [{ text: "漢".repeat(141) }] })).rejects.toThrow("280");
    await expect(schedule({ parts: [{ text: "a\0b" }] })).rejects.toThrow("280");
    const link = `https://example.com/${"a".repeat(300)}`;
    await world.as(ann).posts.schedule(write({ parts: [{ text: `${"a".repeat(256)} ${link}` }] }));
  });

  test("keeps text in one form and without a loose end", async () => {
    const { post } = await world
      .as(ann)
      .posts.schedule(write({ parts: [{ text: "  Cafe\u0301\n\n " }] }));
    expect(post).toMatchObject({ parts: [{ text: "  Café" }] });
  });

  test("takes 20 photos, or one GIF, or one video, without words", async () => {
    const media = async (...kinds: ("image" | "gif" | "video")[]) =>
      Promise.all(kinds.map((kind) => world.upload(ann, kind)));
    const photos = Array.from({ length: 20 }, () => "image" as const);
    for (const kinds of [photos, ["gif"], ["video"]] as const)
      await world
        .as(ann)
        .posts.schedule(write({ parts: [{ text: "", media: await media(...kinds) }] }));
    for (const kinds of [
      [...photos, "image"],
      ["gif", "image"],
      ["video", "video"],
    ] as const)
      await expect(
        schedule({ parts: [{ text: "", media: await media(...kinds) }] }),
      ).rejects.toThrow("20 photos, one GIF or one video");
  });

  test("takes only uploads that are yours and unused", async () => {
    const [mine, theirs, failed] = [
      await world.upload(ann),
      await world.upload(bob),
      await world.upload(ann, "image", false),
    ];
    const using = (...media: { id: string }[]) => ({ parts: [{ text: "", media }] });
    await expect(schedule(using(failed))).rejects.toThrow("hasn’t finished uploading");
    await expect(schedule(using(theirs))).rejects.toThrow("missing");
    await expect(schedule(using(mine, mine))).rejects.toThrow("missing");
    await schedule(using(mine));
    await expect(schedule(using(mine))).rejects.toThrow("missing");
  });

  test("takes one poll, and no photos beside it", async () => {
    const poll = { options: ["Yes", "No"], minutes: 60 };
    await expect(
      schedule({
        parts: [
          { text: "a", poll },
          { text: "b", poll },
        ],
      }),
    ).rejects.toThrow("one poll");
    await expect(
      schedule({
        parts: [{ text: "a", poll, media: [await world.upload(ann)] }],
      }),
    ).rejects.toThrow("not both");
    await expect(schedule({ parts: [{ text: "", poll }] })).rejects.toThrow(
      "Write something first.",
    );
    const blank = { ...poll, options: ["Yes", "\u200B\u3164"] };
    await expect(schedule({ parts: [{ text: "a", poll: blank }] })).rejects.toThrow("is empty");
  });

  test("the last link gets the preview, unless it was closed or there is a photo", async () => {
    const card = { url: "https://b.example", site: "b", title: "B", description: "", image: null };
    await world.db
      .insertInto("linkCards")
      .values({ url: "https://b.com/x", card: JSON.stringify(card) })
      .execute();
    const text = "https://a.com then b.com/x.";
    const { posts } = world.as(ann);
    const { id } = await posts.schedule(
      write({
        parts: [
          { text },
          { text, noLink: true },
          { text, media: [await world.upload(ann)] },
          { text: "https://unknown.com" },
        ],
      }),
    );
    expect(await posts.get({ id })).toMatchObject({
      post: { parts: [{ link: card }, { link: null }, { link: null }, { link: null }] },
    });
  });

  test("quotes only what is out and can be seen", async () => {
    const [waiting, hidden, gone] = [
      await world.post(ann, { waiting: true }),
      await world.post(bob),
      await world.post(cat),
    ];
    await world.db.insertInto("blocks").values({ blockerId: bob, blockedId: ann }).execute();
    await world.as(cat).posts.remove({ id: gone });
    await expect(schedule({ quoteId: waiting })).rejects.toThrow("hasn’t gone out yet");
    await expect(schedule({ quoteId: hidden })).rejects.toThrow("can’t see this post");
    await expect(schedule({ quoteId: gone })).rejects.toThrow("was deleted");
    await expect(schedule({ quoteId: newId() })).rejects.toThrow("doesn’t exist");
  });

  test("leaves out tagged people who are blocked, made up or you", async () => {
    await world.db.insertInto("blocks").values({ blockerId: bob, blockedId: ann }).execute();
    const { post } = await world
      .as(ann)
      .posts.schedule(write({ tagged: [bob, cat, cat, ann, newId()] }));
    expect(post).toMatchObject({ tagged: [{ handle: "cat" }] });
  });

  test("replaces the draft it came from", async () => {
    const draft = (id: string) => ({
      id,
      body: {
        parts: [{ text: "Hm", media: [], poll: null }],
        dueAt: null,
        quoteId: null,
        replyPolicy: "everyone" as const,
        sensitive: false,
        tagged: [],
      },
    });
    const [mine, theirs] = [newId(), newId()];
    await world.as(ann).drafts.save(draft(mine));
    await world.as(bob).drafts.save(draft(theirs));
    await world.as(ann).posts.schedule(write({ draftId: mine }));
    await world.as(ann).posts.schedule(write({ draftId: theirs }));
    expect(await world.as(ann).drafts.list()).toEqual([]);
    expect(await world.as(bob).drafts.list()).toHaveLength(1);
  });
});
