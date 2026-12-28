import { afterEach, expect, test, vi } from "vite-plus/test";

import { createApi } from "#/shared/client.ts";

import { explain } from "./query-client.ts";

afterEach(() => vi.unstubAllGlobals());

const ours = "It didn’t work. It’s on our side. Try again in a moment.";
const refusal = { defined: true, code: "TOO_MANY", status: 422, message: "That’s enough." };

test.for([
  [
    "no answer",
    () => Promise.reject(new TypeError("Failed")),
    "It didn’t work. Check your connection.",
  ],
  ["a failure of the server", () => Response.json({ message: "Oh" }, { status: 500 }), ours],
  ["the page of a proxy", () => new Response("<h1>Bad gateway</h1>", { status: 502 }), ours],
  ["a refusal", () => Response.json(refusal, { status: 422 }), "That’s enough."],
] as const)("%s is explained as what it is", async ([, answer, words]) => {
  vi.stubGlobal("fetch", async () => await answer());
  const error: unknown = await createApi({ origin: "http://localhost" })
    .drafts.list()
    .then(
      () => null,
      (reason: unknown) => reason,
    );
  expect(explain(error, "It didn’t work.")).toBe(words);
});
