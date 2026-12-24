import { expect, test } from "vite-plus/test";

import { tokenBefore } from "./suggestions.tsx";

test.each([
  ["hi @mar", { kind: "@", words: "mar", start: 3 }],
  ["@m", { kind: "@", words: "m", start: 0 }],
  ["(@mar", { kind: "@", words: "mar", start: 1 }],
  ["about #Café", { kind: "#", words: "Café", start: 6 }],
  ["hi @", null],
  ["hi @mar ", null],
  ["me@mar", null],
  ["a&#39", null],
  ["https://example.com/a#b", null],
  ["@averyveryverylong", null],
])("offers names and tags in %s", (text, expected) => {
  expect(tokenBefore(text)).toEqual(expected);
});
