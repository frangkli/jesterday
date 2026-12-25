import { expect, test } from "vite-plus/test";

import { isTag, nameIn, wordsIn } from "./words.ts";

test.each([
  ["bread", ["bread"]],
  ["bread soup", ["bread", "soup"]],
  ['"four forks" -bread from:marta since:2026-12-01', ["four forks"]],
  ["bread OR soup", ["bread", "soup"]],
  ["#birdcount robins", ["robins"]],
  ['-"not this" "never closed', ["never closed"]],
  ["filter:follows", []],
])("%s looks for %j", (query, words) => {
  expect(wordsIn(query)).toEqual(words);
});

test("a tag by itself has a page of its own", () => {
  expect(["#birdcount", "#birdcount robins", "birdcount", "#"].filter(isTag)).toEqual([
    "#birdcount",
  ]);
});

test("only plain words can be a name", () => {
  expect(
    ["marta ruiz", '"Marta Ruiz"', "@marta", "marta -ruiz", "marta from:ann", "#marta"].map(nameIn),
  ).toEqual(["marta ruiz", "Marta Ruiz", "@marta", "", "", ""]);
});
