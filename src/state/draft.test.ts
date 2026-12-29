// @vitest-environment happy-dom
import { beforeEach, expect, test } from "vite-plus/test";

import type { Media } from "#/shared/contract.ts";

import { person, plainPost } from "../../test/posts.ts";
import {
  bringBackDraft,
  canPost,
  dueOf,
  forgetDraft,
  fromAccount,
  hasChanges,
  isEmptyDraft,
  newPart,
  newPoll,
  openDraft,
  readDraft,
  restoreDrafts,
  sendOff,
  startDraft,
  toDraftBody,
  updateAttachment,
  updateDraft,
  updatePart,
} from "./draft.ts";

const media = (id: string): Media => ({
  id,
  kind: "image",
  url: `/media/${id}`,
  small: `/media/${id}`,
  poster: null,
  width: 4,
  height: 3,
  seconds: null,
  alt: "",
  color: null,
});
const write = (text: string) => updatePart(readDraft().parts[0]!.key, { text });

beforeEach(() => {
  while (!isEmptyDraft(readDraft())) forgetDraft(sendOff().id);
  startDraft({});
});

test("without a chosen day it is always a month from now, and never sooner than a week", () => {
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  const at = (now: Date) => dueOf(readDraft(), { now, timeZone });
  expect(at(new Date(2026, 11, 24, 9))).toEqual(new Date(2027, 0, 24, 9));
  expect(at(new Date(2026, 11, 24, 9, 30))).toEqual(new Date(2027, 0, 24, 9, 30));

  // A day alone goes along with the time at which Post is pressed. A time stays.
  updateDraft({ dueAt: new Date(2027, 0, 2, 9).toISOString(), isTimed: false });
  expect(at(new Date(2026, 11, 24, 12))).toEqual(new Date(2027, 0, 2, 12));
  updateDraft({ isTimed: true });
  expect(at(new Date(2026, 11, 24, 12))).toEqual(new Date(2027, 0, 2, 9));
  // Left lying around for a week, it is too close.
  expect(at(new Date(2026, 11, 30, 12))).toEqual(new Date(2027, 0, 6, 12));
});

test("what is enough to post", () => {
  expect(canPost(readDraft())).toBe(false);
  write(" \u200B ");
  expect(canPost(readDraft())).toBe(false);
  write("Hello");
  expect(canPost(readDraft())).toBe(true);
  updateDraft({ parts: [...readDraft().parts, newPart()] });
  expect(canPost(readDraft())).toBe(true);
  write("x".repeat(281));
  expect(canPost(readDraft())).toBe(false);

  // A poll needs a question and two answers.
  startDraft({});
  const { key } = readDraft().parts[0]!;
  const poll = newPoll();
  updatePart(key, { poll });
  expect(canPost(readDraft())).toBe(false);
  poll.answers[0]!.text = "Tea";
  poll.answers[1]!.text = "Coffee";
  updatePart(key, { text: "Which?", poll });
  expect(canPost(readDraft())).toBe(true);
});

test("a draft from the account is only worth saving again once it has changed", () => {
  write("Look at https://example.com");
  updateDraft({ dueAt: "2027-03-01T12:00:00.000Z", isTimed: true, quote: plainPost("quoted") });
  updatePart(readDraft().parts[0]!.key, {
    closedLink: "https://example.com",
    media: [{ key: "a", shown: media("a"), saved: media("a"), alt: "A" }],
  });
  const body = toDraftBody(readDraft());
  const draft = fromAccount({ id: "x", updatedAt: "2026-12-24T00:00:00.000Z", body }, null);
  expect(toDraftBody(draft)).toEqual({ ...body, quoteId: null });
  expect(hasChanges(draft)).toBe(false);
  expect(hasChanges({ ...draft, sensitive: true })).toBe(true);
});

test("starting something else puts what was being written aside, and it comes back", () => {
  write("The first");
  startDraft({ quote: plainPost("quoted") });
  expect(readDraft().quote?.id).toBe("quoted");
  write("The second");
  const { id } = sendOff();
  expect(readDraft().parts[0]!.text).toBe("The first");
  forgetDraft(id);
});

test("one that wasn’t sent comes back with the uploads that arrived meanwhile", () => {
  write("With a photo");
  const { id, parts } = readDraft();
  updatePart(parts[0]!.key, { media: [{ key: "a", shown: media("a"), saved: null, alt: "" }] });
  const sent = sendOff();
  expect(readDraft().id).not.toBe(id);
  updateAttachment("a", { saved: media("saved") });
  bringBackDraft(sent);
  expect(readDraft().id).toBe(id);

  // Unless something new is being written. Then that stays, and this one waits on the device.
  const again = sendOff();
  write("Something new");
  bringBackDraft(again);
  expect(readDraft().parts[0]!.text).toBe("Something new");
  openDraft(again);
  expect(readDraft().id).toBe(id);
});

/** As the page finds it after a reload. */
const leave = (name: string, draft: object) =>
  localStorage.setItem(`draft-1 ${name}`, JSON.stringify({ at: 1, draft }));

test("a draft comes back whole after a reload", async () => {
  write("With everything");
  updateDraft({
    parts: [
      {
        ...readDraft().parts[0]!,
        media: [{ key: "a", shown: media("a"), saved: media("a"), alt: "A door" }],
        closedLink: "https://example.com",
      },
      { ...newPart("And a poll"), poll: newPoll() },
    ],
    dueAt: "2027-03-01T12:00:00.000Z",
    isTimed: true,
    quote: plainPost("0123456789abcdef"),
    replyPolicy: "following",
    sensitive: true,
    tagged: [person("ada")],
    account: { updatedAt: "2026-12-24T00:00:00.000Z", body: "{}" },
  });
  const draft = readDraft();
  leave("ada whole", draft);
  forgetDraft(sendOff().id);
  await restoreDrafts("ada");
  expect(readDraft()).toEqual(draft);
});

test("the words come back whatever an older version left around them", async () => {
  localStorage.setItem("draft-1 bob cut", '{"at":3,"dra');
  leave("bob odd", { id: "odd" });
  leave("bob older", {
    id: "older",
    parts: [{ key: "a", text: "Still here", media: [{ url: "/old" }] }],
    quote: { id: "quoted" },
    replyPolicy: "friends",
  });
  await restoreDrafts("bob");
  expect(readDraft()).toEqual({
    id: "older",
    parts: [{ key: "a", text: "Still here", media: [], poll: null, closedLink: null }],
    dueAt: null,
    isTimed: false,
    quote: null,
    replyPolicy: "everyone",
    sensitive: false,
    tagged: [],
    account: null,
  });
});
