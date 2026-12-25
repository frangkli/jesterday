import { once } from "node:events";
import net from "node:net";

import { expect, test } from "@playwright/test";

import { startApp } from "./app.ts";
import { complaintsOf, open, postsOf, signIn } from "./people.ts";

/** Slow enough that the first HTML goes out before everything in it is there. */
const LATE_MS = 100;

/** Stands between the server and Postgres, and takes its time with every question. */
async function startSlowDatabase(database: URL) {
  const proxy = net.createServer((near) => {
    const far = net.connect(Number(database.port), database.hostname);
    near.on("data", (data) => setTimeout(() => far.write(data), LATE_MS));
    far.pipe(near);
    for (const [one, other] of [
      [near, far],
      [far, near],
    ] as const)
      one.on("error", () => {}).on("close", () => other.destroy());
  });
  await once(proxy.listen(0, "127.0.0.1"), "listening");
  const address = proxy.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const url = new URL(database);
  url.host = `127.0.0.1:${address.port}`;
  return { url: url.href, close: () => proxy.close() };
}

test("a page is the same in the browser when the database is slow", async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, "frangkli");
  await page.goto("/kofimensah");
  const post = await postsOf(page).first().getAttribute("data-post");
  await page.goto("/lists");
  const list = await page
    .getByRole("main")
    .getByRole("link", { name: /Allotment people/ })
    .first()
    .getAttribute("href");

  const database = await startSlowDatabase(new URL(process.env.DATABASE_URL!));
  const port = Number(new URL(baseURL!).port) + 2;
  const app = await startApp(port, { DATABASE_URL: database.url });
  try {
    const complaints = complaintsOf(page);
    for (const address of ["/", `/kofimensah/post/${post}`, `${list}/members`, "/scheduled"])
      await open(page, `http://localhost:${port}${address}`);
    expect(complaints).toEqual([]);
  } finally {
    app.kill();
    database.close();
  }
});
