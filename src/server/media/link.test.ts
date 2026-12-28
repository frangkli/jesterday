import { readFile } from "node:fs/promises";
import http from "node:http";

import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";

import { createWorld, type World } from "../../../test/world.ts";
import { cardKey } from "../posts/parts.ts";
import { previewLink, removeUnusedCards } from "./link.ts";
import { parsePage } from "./page.ts";
import { type Internet, isPublic, publicUrl } from "./public.ts";
import { storage } from "./storage.ts";

const photo = await readFile("sample/photos/birds.webp");
const page = (head: string) => `<!doctype html><html><head>${head}</head><body>Hello</body></html>`;
const CARD = page(`<title>Fallback</title><meta property="og:title" content="Tide &amp; time">
  <meta name="description" content="When the water comes"><meta property="og:image" content="/tide.webp">`);

let asked: string[] = [];
const server = http.createServer((request, response) => {
  asked.push(`${request.headers.host?.split(":")[0]}${request.url}`);
  const html = (body: string | Buffer, type = "text/html; charset=utf-8") =>
    response.writeHead(200, { "content-type": type }).end(body);
  const move = (location: string) => response.writeHead(302, { location }).end();
  const pages: Record<string, () => unknown> = {
    "/tides": () => html(CARD),
    "/tide.webp": () => html(photo, "image/webp"),
    "/svg": () =>
      html(
        page(`<meta property="og:title" content="A"><meta property="og:image" content="/x.svg">`),
      ),
    "/x.svg": () => html("<svg xmlns='http://www.w3.org/2000/svg'/>", "image/svg+xml"),
    "/moved": () => move("https://other.example.org/tides"),
    "/inside": () => move("http://inside.example.org/tides"),
    "/loopback": () => move("http://127.0.0.1/tides"),
    "/circle": () => move("/circle"),
    "/japanese": () =>
      html(
        Buffer.concat([
          Buffer.from(
            `<meta charset="shift_jis"><meta property="og:description" content="x"><title>`,
          ),
          Buffer.from([0x93, 0xfa, 0x96, 0x7b]),
          Buffer.from("</title>"),
        ]),
        "text/html",
      ),
    "/deep": () => html(`${"<b>".repeat(100_000)}${"</i>".repeat(100_000)}`),
    "/slow": () => response.writeHead(200, { "content-type": "text/html" }).write("<title>"),
    "/endless": () => {
      response.writeHead(200, { "content-type": "text/html" });
      const more = () => {
        while (!response.destroyed && response.write("x".repeat(65_536)));
      };
      response.on("drain", more);
      more();
    },
  };
  (pages[request.url ?? ""] ?? (() => response.writeHead(404).end()))();
});

/** Every name leads to the small server above, except the one that leads inside. */
let via: Internet;
let world: World;
let ann: string;
beforeAll(async () => {
  process.env.APP_URL = "https://our.example.org";
  world = await createWorld();
  ann = await world.person("ann");
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  via = {
    port: address.port,
    patience: 500,
    lookup: (host, done) =>
      done(null, [{ address: host.startsWith("inside") ? "127.0.0.2" : "127.0.0.1", family: 4 }]),
    isPublic: (found) => found === "127.0.0.1",
  };
});
beforeEach(() => {
  asked = [];
});
afterAll(async () => {
  server.closeAllConnections();
  server.close();
  await world.end();
});

const preview = (address: string) => previewLink(world.db, ann, address, via);

test("a card with its picture kept here, and no second visit", async () => {
  const card = await preview("https://www.example.org/tides".replace("https", "http"));
  expect(card).toEqual({
    url: "http://www.example.org/tides",
    site: "example.org",
    title: "Tide & time",
    description: "When the water comes",
    image: card!.image,
  });
  expect(card!.image).toMatch(/^\/media\/[0-9a-f]{40}\.webp$/);
  expect(await storage().has(card!.image!.slice(7))).toBe(true);
  expect(asked).toEqual(["www.example.org/tides", "www.example.org/tide.webp"]);
  expect(await preview("http://www.example.org/tides")).toEqual(card);
  expect(asked).toHaveLength(2);
});

test("an old card is made again, and stays when the page is gone", async () => {
  const address = "http://old.example.org/tides";
  const card = await preview(address);
  await sql`UPDATE link_cards SET fetched_at = now() - interval '8 days'`.execute(world.db);
  const newer = await preview(address);
  expect(newer!.image).not.toBe(card!.image);
  expect(await storage().has(card!.image!.slice(7))).toBe(false);

  const gone = "http://old.example.org/gone";
  await sql`UPDATE link_cards SET fetched_at = now() - interval '8 days', url = ${cardKey(ann, gone)}
    WHERE url = ${cardKey(ann, address)}`.execute(world.db);
  expect(await preview(gone)).toEqual(newer);
  asked = [];
  expect(await preview(gone)).toEqual(newer);
  expect(asked).toEqual([]);

  // The same when it is the card that everyone shares.
  await sql`UPDATE link_cards SET fetched_at = now() - interval '8 days', url = ${gone}
    WHERE url = ${cardKey(ann, gone)}`.execute(world.db);
  expect(await preview(gone)).toEqual(newer);
  asked = [];
  expect(await preview(gone)).toEqual(newer);
  expect(asked).toEqual([]);
});

test("a preview goes with its picture after a week, unless a post shows it", async () => {
  const [used, unused] = ["http://used.example.org/tides", "http://unused.example.org/tides"];
  const cards = [await preview(used), await preview(unused)];
  const isThere = () => Promise.all(cards.map((card) => storage().has(card!.image!.slice(7))));
  const id = await world.post(ann, { waiting: true });
  await sql`UPDATE posts SET parts = jsonb_set(parts, '{0,link}', to_jsonb(${used}::text))
    WHERE id = ${id}`.execute(world.db);
  await removeUnusedCards(world.db);
  expect(await isThere()).toEqual([true, true]);

  await sql`UPDATE link_cards SET fetched_at = now() - interval '8 days'`.execute(world.db);
  await removeUnusedCards(world.db);
  expect(await isThere()).toEqual([true, false]);
  await world.as(ann).posts.remove({ id });
  await removeUnusedCards(world.db);
  expect(await isThere()).toEqual([false, false]);
});

test("the card that everyone shares takes the place of what the writers had", async () => {
  const address = "http://shared.example.org/tides";
  await sql`DELETE FROM link_cards`.execute(world.db);
  const card = JSON.stringify(await preview(address));
  const add = (...keys: string[]) =>
    world.db
      .insertInto("linkCards")
      .values(keys.map((url) => ({ url, card, fetchedAt: new Date(0) })))
      .execute();
  const left = async () =>
    (await world.db.selectFrom("linkCards").select("url").orderBy("url").execute()).map(
      ({ url }) => url,
    );
  const bob = await world.person("bobby");
  const parts = sql<string>`jsonb_build_array(jsonb_build_object('link', ${address}::text))`;
  const show = (id: string) =>
    world.db.updateTable("posts").set({ parts }).where("id", "=", id).execute();

  await sql`UPDATE link_cards SET fetched_at = '1970-01-01'`.execute(world.db);
  await show(await world.post(ann, { waiting: true }));
  await add(address, cardKey(bob, address));
  await removeUnusedCards(world.db);
  // Only a post that waits has this link, so nobody else may find a card for it.
  expect(await left()).toEqual([cardKey(ann, address)]);

  await show(await world.post(bob));
  await add(address, cardKey(bob, address));
  await removeUnusedCards(world.db);
  expect(await left()).toEqual([address, cardKey(ann, address)].toSorted());
});

test("redirects are followed to other sites, but never inside", async () => {
  expect(await preview("http://a.example.org/loopback")).toBeNull();
  expect(await preview("http://a.example.org/circle")).toBeNull();
  asked = [];
  expect(await preview("http://a.example.org/inside")).toBeNull();
  expect(await preview("http://inside.example.org/tides")).toBeNull();
  expect(asked).toEqual(["a.example.org/inside"]);
});

test("a name that changes its answer is not trusted twice", async () => {
  let answers = 0;
  const changing: Internet = {
    ...via,
    lookup: (_host, done) =>
      done(null, [{ address: answers++ ? "127.0.0.2" : "127.0.0.1", family: 4 }]),
  };
  const card = await previewLink(world.db, ann, "http://changing.example.org/tides", changing);
  // The page came from the first answer. The picture needed a second one, and that was refused.
  expect(card).toMatchObject({ title: "Tide & time", image: null });
});

test("pages that are slow, endless, bottomless or say nothing useful get no card", async () => {
  expect(await preview("http://a.example.org/missing")).toBeNull();
  expect(await preview("http://a.example.org/svg")).toBeNull();
  expect(await preview("http://a.example.org/tide.webp")).toBeNull();
  expect(await preview("http://a.example.org/endless")).toBeNull();
  const started = Date.now();
  expect(await preview("http://a.example.org/deep")).toBeNull();
  expect(await preview("http://a.example.org/slow")).toBeNull();
  expect(Date.now() - started).toBeLessThan(2000);
});

test("the charset in the page is used", async () => {
  expect((await preview("http://a.example.org/japanese"))?.title).toBe("日本");
});

test("thirty new links a minute, and known ones for free", async () => {
  const bob = await world.person("bob");
  const ask = (name: string) => previewLink(world.db, bob, `http://${name}.example.org/tides`, via);
  for (let index = 0; index < 30; index++) await ask(`site${index}`);
  await expect(ask("one-more")).rejects.toThrow("in a minute");
  expect(await ask("site3")).not.toBeNull();
});

test("addresses that lead to machines of our own", () => {
  for (const address of `127.0.0.1 10.1.2.3 172.16.0.1 172.31.255.255 192.168.1.1 169.254.169.254 100.64.0.1
    0.0.0.0 224.0.0.1 255.255.255.255 ::1 :: fe80::1 fd00::1 ::ffff:127.0.0.1 ::ffff:8.8.8.8 64:ff9b::7f00:1
    2002:7f00:1:: 2001::1 ff02::1`.split(/\s+/))
    expect([address, isPublic(address)]).toEqual([address, false]);
  for (const address of [
    "1.1.1.1",
    "172.32.0.1",
    "100.128.0.1",
    "2606:4700::1111",
    "2001:4860:4860::8888",
  ])
    expect([address, isPublic(address)]).toEqual([address, true]);

  for (const address of `http://127.1/ http://0x7f000001/ http://2130706433/ http://[::1]/ http://localhost/
    https://example.org:8080/ https://me@example.org/ ftp://example.org/ file:///etc/passwd javascript:alert(1)
    https://our.example.org/post/1 https://our.example.org./ nonsense`.split(/\s+/))
    expect([address, publicUrl(address)]).toEqual([address, null]);
});

test("what counts as the title", () => {
  const titleOf = (html: string) => parsePage(html, new URL("https://example.org/a/"))?.title;
  const about = `<meta name=description content="About">`;
  expect(titleOf(`${about}<svg><title>Menu</title></svg><title>Real\n title</title>`)).toBe(
    "Real title",
  );
  expect(titleOf(`${about}<!-- <title>Hidden</title> --><title>Shown</title>`)).toBe("Shown");
  expect(titleOf(`${about}<script>"<title>Script</title>"</script><title>Shown</title>`)).toBe(
    "Shown",
  );
  expect(titleOf(`${about}<title>Pay\u202Epal</title>`)).toBe("Paypal");
  expect(titleOf(`<title>Sign in</title>`)).toBeUndefined();
  expect(titleOf(`${about}<title>${"a".repeat(500)}</title>`)).toHaveLength(200);
});
