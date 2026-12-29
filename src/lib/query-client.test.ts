import { afterEach, expect, test, vi } from "vite-plus/test";

import { createApi } from "#/shared/client.ts";

import { explain, whyFailed } from "./query-client.ts";

afterEach(() => vi.unstubAllGlobals());

const ours = "It didn’t work. It’s on our side. Try again in a moment.";
const failure = {
  defined: false,
  code: "INTERNAL_SERVER_ERROR",
  status: 500,
  message: "If you tell us about it, add this number: 48213077",
};
const refusal = { defined: true, code: "TOO_MANY", status: 422, message: "That’s enough." };

test.for([
  [
    "no answer",
    () => Promise.reject(new TypeError("Failed to fetch")),
    "It didn’t work. Check your connection.",
  ],
  [
    "a failure of the server",
    () => Response.json(failure, { status: 500 }),
    "It didn’t work. It’s on our side (error 48213077). Try again in a moment.",
  ],
  ["a failure without a number", () => Response.json({ message: "Oh" }, { status: 500 }), ours],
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

test("a mistake in the page is not blamed on someone’s connection", () => {
  const mistake = new TypeError("Cannot read properties of undefined (reading 'person')");
  expect(whyFailed(mistake)).toBe("It’s on our side. Try again in a moment.");
  // Of an error on the server, only the words come with the page.
  expect(whyFailed(new Error(failure.message))).toContain("(error 48213077)");
});
