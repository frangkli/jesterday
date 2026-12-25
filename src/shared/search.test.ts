import { expect, test } from "vite-plus/test";

import { parseQuery } from "./search.ts";

test("takes apart what someone looks for", () => {
  const typed =
    'from:Ann -from:@bob TO:cat "a #b" -"c d" #Cats! -#dogs x#1 filter:media min_faves:5';
  expect(parseQuery(typed)).toEqual({
    from: [
      { value: "ann", without: false },
      { value: "bob", without: true },
    ],
    to: [{ value: "cat", without: false }],
    tags: [
      { value: "cats", without: false },
      { value: "dogs", without: true },
    ],
    filters: [{ value: "media", without: false }],
    likes: 5,
    since: null,
    until: null,
    words: ['"a #b"', '-"c d"', "x#1"],
    unknown: [],
  });
});

test.each([
  ["filter:images", ["filter:images"]],
  ["since:tomorrow until:2026-02-30", ["since:tomorrow", "until:2026-02-30"]],
  ["lang:en from:not-a-handle", ["lang:en", "from:not-a-handle"]],
  // What only has a colon in it.
  ["https://example.com 12:30 note: “a:b”", []],
])("%s has these that look like more than they are: %j", (typed, unknown) => {
  expect(parseQuery(typed).unknown).toEqual(unknown);
});
