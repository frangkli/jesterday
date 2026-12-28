import { readFile } from "node:fs/promises";

import { expect, test } from "vite-plus/test";

import { type Api, describeApi, findBreaks, RECORD } from "../scripts/api.ts";

test("the API only grew, and what is new in it is written down", async () => {
  const record = JSON.parse(await readFile(RECORD, "utf8"));
  const now = describeApi();
  expect(findBreaks(record, now), "This breaks clients that people already have").toEqual([]);
  expect(now, "Run `vp run api` to add what is new to test/api.json").toEqual(record);
});

const API = JSON.stringify({
  routes: {
    "PUT /posts/{id}/like": {
      takes: {
        type: "object",
        properties: {
          on: { type: "boolean" },
          note: { type: ["string", "null"], maxLength: 50 },
          sort: { type: "string", enum: ["top", "latest"] },
          size: { type: "integer" },
        },
        required: ["on"],
      },
      gives: { anyOf: [{ $ref: "#/$defs/Post" }, { $ref: "#/$defs/Gone" }] },
      fails: { CLOSED: { status: 409 } },
    },
  },
  shapes: {
    takes: {},
    gives: {
      Post: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["post", "reply"] },
          likes: { type: "number" },
        },
        required: ["kind", "likes"],
      },
      Gone: { type: "object", properties: { gone: { type: "string" } }, required: ["gone"] },
    },
  },
} satisfies Api);

test.each([
  ["a route is renamed", "/like", "/likes", "PUT /posts/{id}/like is gone"],
  ["a method changes", "PUT", "POST", "PUT /posts/{id}/like is gone"],
  ["a field is renamed", '"likes":', '"hearts":', "Post.likes is gone"],
  ["a field can be missing", '["kind","likes"]', '["kind"]', "Post.likes can now be missing"],
  ["a field can be null", '"number"', '["number","null"]', "Post.likes can now be null"],
  ["a word is renamed", '"reply"', '"answer"', "Post.kind can no longer be “reply”"],
  [
    "an answer can be something new",
    '"anyOf":[',
    '"anyOf":[{"type":"object","properties":{"ad":{"type":"string"}}},',
    "PUT /posts/{id}/like can now be object",
  ],
  ["an error changes", "409", "422", "PUT /posts/{id}/like no longer fails with the same CLOSED"],
  ["less is allowed", "50", "40", "PUT /posts/{id}/like.note has a stricter maxLength: 40"],
  [
    "only some text is allowed",
    '"maxLength":50',
    '"maxLength":50,"format":"email"',
    "PUT /posts/{id}/like.note has another format: email",
  ],
  [
    "nothing is not allowed",
    '["string","null"]',
    '"string"',
    "PUT /posts/{id}/like.note can no longer be null",
  ],
  ["a choice is gone", ',"latest"', "", "PUT /posts/{id}/like.sort can no longer be “latest”"],
  ["more is needed", '["on"]', '["on","note"]', "PUT /posts/{id}/like.note has to be sent"],
])("says so when %s", (_what, before, after, words) => {
  expect(API).toContain(before);
  expect(findBreaks(JSON.parse(API), JSON.parse(API.replace(before, after)))).toEqual([words]);
});

test.each([
  ["more is allowed", "50", "60"],
  ["any number is allowed", '"integer"', '"number"'],
  ["there is a new choice", '"latest"', '"latest","oldest"'],
  ["an answer has a new word", '"reply"', '"reply","quote"'],
  ["an answer has a new field", '"likes":', '"saves":{"type":"integer"},"likes":'],
  ["a request has a new field that can be left out", '"note":', '"why":{"type":"string"},"note":'],
])("says nothing when %s", (_what, before, after) => {
  expect(API).toContain(before);
  expect(findBreaks(JSON.parse(API), JSON.parse(API.replace(before, after)))).toEqual([]);
});
