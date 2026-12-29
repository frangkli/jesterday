import * as z from "zod/mini";

import { type Clock, monthFromNow } from "#/lib/dates.ts";
import { clampDue, dueRange, withTime } from "#/lib/days.ts";
import { createOutside } from "#/lib/outside.ts";
import { deviceStorage, tabStorage } from "#/lib/storage.ts";
import {
  type Draft as AccountDraft,
  type DraftBody,
  type PlainPost,
  shapes,
} from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { isBlank, MAX_WEIGHT, parseEntities, weightedLength } from "#/shared/text.ts";

/*
 * These are read back from the device, where an older version of the site may have left them. The words
 * have to be there. Anything else that doesn't fit is as if it had never been chosen.
 */

/** A photo, GIF or video that someone added. */
const Attachment = z.object({
  key: z.string(),
  /** What to show. It stays the file on this device after the upload, so nothing flickers. */
  shown: shapes.Media,
  /** The same on the server. Null until it is there. */
  saved: z.nullable(shapes.Media),
  alt: z.string(),
});
export type Attachment = z.infer<typeof Attachment>;

/** An answer has a name of its own, so removing one closes that row and not the last one. */
const PollAnswer = z.object({ key: z.string(), text: z.string() });
export type PollAnswer = z.infer<typeof PollAnswer>;

const DraftPoll = z.object({ answers: z.array(PollAnswer), minutes: z.number() });
export type DraftPoll = z.infer<typeof DraftPoll>;

const DraftPart = z.object({
  key: z.string(),
  text: z.string(),
  media: z.catch(z.array(Attachment), []),
  poll: z.catch(z.nullable(DraftPoll), null),
  /** The link whose preview was closed. Another link shows its own again. */
  closedLink: z.catch(z.nullable(z.string()), null),
});
export type DraftPart = z.infer<typeof DraftPart>;

const Draft = z.object({
  /** Also what the post will be called, so however often it is sent, it is one post. */
  id: z.string(),
  parts: z.array(DraftPart).check(z.minLength(1)),
  /** Null until someone chooses a day. Until then it is always a month from now. */
  dueAt: z.catch(z.nullable(shapes.When), null),
  /** Whether they also chose a time. Until then it is the time at which they press Post. */
  isTimed: z.catch(z.boolean(), false),
  quote: z.catch(z.nullable(shapes.PlainPost), null),
  replyPolicy: z.catch(shapes.ReplyPolicy, "everyone"),
  sensitive: z.catch(z.boolean(), false),
  tagged: z.catch(z.array(shapes.Person), []),
  /** What it was when it came from the account's drafts, as text to compare it with. */
  account: z.catch(z.nullable(z.object({ updatedAt: z.string(), body: z.string() })), null),
});
export type Draft = z.infer<typeof Draft>;

const DAY_MINUTES = 24 * 60;

export const newAnswer = (text = ""): PollAnswer => ({ key: newId(), text });
export const newPoll = (): DraftPoll => ({
  answers: [newAnswer(), newAnswer()],
  minutes: DAY_MINUTES,
});
export const newPart = (text = ""): DraftPart => ({
  key: newId(),
  text,
  media: [],
  poll: null,
  closedLink: null,
});
const newDraft = (start: { text?: string; quote?: PlainPost } = {}): Draft => ({
  id: newId(),
  parts: [newPart(start.text)],
  dueAt: null,
  isTimed: false,
  quote: start.quote ?? null,
  replyPolicy: "everyone",
  sensitive: false,
  tagged: [],
  account: null,
});

/* What is in one */

export const remainingIn = (text: string) => MAX_WEIGHT - weightedLength(text);
const answersOf = (poll: DraftPoll) =>
  poll.answers.map(({ text }) => text.trim()).filter((text) => !isBlank(text));
export const lastLink = (text: string) =>
  parseEntities(text).findLast(({ type }) => type === "url")?.value ?? null;

export const isEmptyPart = ({ text, media, poll }: DraftPart) =>
  isBlank(text) && media.length === 0 && poll === null;
const isReady = ({ text, media, poll }: DraftPart) => {
  if (remainingIn(text) < 0) return false;
  return poll ? !isBlank(text) && answersOf(poll).length > 1 : !isBlank(text) || media.length > 0;
};

/** Nothing written in it. What it quotes and when it goes out are no loss. */
export const isEmptyDraft = ({ parts }: Draft) => parts.every(isEmptyPart);
/** A part that was added and left empty is no reason to wait. It is left out. */
export const canPost = (draft: Draft) =>
  !isEmptyDraft(draft) && draft.parts.every((part) => isEmptyPart(part) || isReady(part));

/** When it goes out if Post is pressed now. */
export function dueOf({ dueAt, isTimed }: Draft, clock: Clock) {
  const day = dueAt === null ? monthFromNow(clock) : new Date(dueAt);
  return clampDue(isTimed ? day : withTime(day, clock.now), dueRange(clock.now));
}

/** What the server is sent, which is also what it gets as a draft, apart from the empty parts. */
export function toDraftBody(draft: Draft): DraftBody {
  const hasMedia = draft.parts.some(({ media }) => media.length > 0);
  return {
    parts: draft.parts.map(({ text, media, poll, closedLink }) => ({
      text,
      media: media.flatMap(({ saved, alt }) => (saved ? [{ ...saved, alt }] : [])),
      poll: poll && { options: answersOf(poll), minutes: poll.minutes },
      noLink: closedLink !== null && closedLink === lastLink(text),
    })),
    dueAt: draft.dueAt,
    quoteId: draft.quote?.id ?? null,
    replyPolicy: draft.replyPolicy,
    // Both are about photos, and stay behind when the last one is taken out.
    sensitive: hasMedia && draft.sensitive,
    tagged: hasMedia ? draft.tagged : [],
  };
}

/** `quote` is looked up by whoever opens it, because the account only knows its id. */
export function fromAccount({ id, updatedAt, body }: AccountDraft, quote: PlainPost | null): Draft {
  const draft: Draft = {
    ...body,
    id,
    parts: body.parts.map(({ text, media, poll, noLink }) => ({
      key: newId(),
      text,
      media: media.map((saved) => ({ key: saved.id, shown: saved, saved, alt: saved.alt })),
      poll: poll && {
        answers: [...poll.options, "", ""]
          .slice(0, Math.max(2, poll.options.length))
          .map((option) => newAnswer(option)),
        minutes: poll.minutes,
      },
      closedLink: noLink ? lastLink(text) : null,
    })),
    isTimed: body.dueAt !== null,
    quote,
    account: null,
  };
  return { ...draft, account: { updatedAt, body: JSON.stringify(toDraftBody(draft)) } };
}

/** Whether something would be lost if it went. */
export const hasChanges = (draft: Draft) =>
  !isEmptyDraft(draft) &&
  (!draft.account || JSON.stringify(toDraftBody(draft)) !== draft.account.body);

/*
 * Every draft in this tab has a place in the storage of the device and a lock with the same name. The
 * lock goes when the tab does, so another tab can tell a draft that was left behind from one that
 * someone is still writing, and two tabs never write to the same place.
 */

const DRAFTS = "draft-1";
/** However long a page takes to go away, it is less than this. */
const RELOAD_MS = 1000;
/** What the names of this person's drafts begin with, see `prefixOf`. */
let prefix = "";
const keptName = (id: string) => `${prefix}${id}`;
const locks = new Map<string, () => void>();

/** False when another tab has it, and still does after `patience`. */
function lockDraft(name: string, patience?: number) {
  // Only secure pages have locks. Without them every tab is on its own.
  if (locks.has(name) || !window.isSecureContext) return Promise.resolve(true);
  const options = patience ? { signal: AbortSignal.timeout(patience) } : { ifAvailable: true };
  return new Promise<boolean>((resolve) => {
    navigator.locks
      .request(name, options, (held) => {
        resolve(held !== null);
        if (held) return new Promise<void>((release) => locks.set(name, release));
      })
      .catch(() => resolve(false));
  });
}

function unlockDraft(name: string) {
  locks.get(name)?.();
  locks.delete(name);
}

const KeptDraft = z.object({ at: z.number(), draft: Draft });
export type KeptDraft = z.infer<typeof KeptDraft>;

function keepOnDevice(draft: Draft) {
  const name = keptName(draft.id);
  if (!hasChanges(draft)) {
    deviceStorage.remove(name);
    return;
  }
  // An upload that isn't done can't go on after a reload, because the file is gone by then.
  const parts = draft.parts.map((part) => ({
    ...part,
    media: part.media.flatMap((one) =>
      one.saved ? [{ ...one, shown: { ...one.saved, alt: one.alt } }] : [],
    ),
  }));
  const kept: KeptDraft = { at: Date.now(), draft: { ...draft, parts } };
  deviceStorage.write(name, JSON.stringify(kept));
  tabStorage.write(DRAFTS, draft.id);
  void lockDraft(name);
}

const prefixOf = (personId: string) => `${DRAFTS} ${personId} `;

/** Everything that is kept on this device in someone's place, the latest first. */
const readKept = (from = prefix): KeptDraft[] =>
  deviceStorage
    .names()
    .filter((name) => name.startsWith(from))
    .flatMap((name) => deviceStorage.readAs(KeptDraft, name) ?? [])
    .toSorted((a, b) => b.at - a.at);

/** Also those that are open in another tab, as far as they got. */
export const keptBy = (personId: string) => readKept(prefixOf(personId)).map(({ draft }) => draft);

/* The ones in this tab. The last one is the one being written. */

let drafts: Draft[] = [newDraft()];
/** Out of the composer, and on their way to the server. */
let leaving: Draft[] = [];
const currentDraft = () => drafts.at(-1)!;
const draftsShown = createOutside();

function setDrafts(next: Draft[]) {
  drafts = next.length > 0 ? next : [newDraft()];
  draftsShown.changed();
}

/** The one post being written, wherever it is shown. */
export const useDraft = () => draftsShown.useValue(currentDraft, currentDraft());
export const readDraft = currentDraft;

function changeDraft(id: string, next: (draft: Draft) => Draft) {
  const withChange = (draft: Draft) => {
    if (draft.id !== id) return draft;
    const changed = next(draft);
    keepOnDevice(changed);
    return changed;
  };
  leaving = leaving.map(withChange);
  setDrafts(drafts.map(withChange));
}

export const updateDraft = (changes: Partial<Draft>) =>
  changeDraft(currentDraft().id, (draft) => ({ ...draft, ...changes }));

export const updatePart = (key: string, changes: Partial<DraftPart>) =>
  changeDraft(currentDraft().id, (draft) => ({
    ...draft,
    parts: draft.parts.map((part) => (part.key === key ? { ...part, ...changes } : part)),
  }));

/** The same photos, with a change to one of them. */
export const withAttachment = (media: Attachment[], key: string, changes: Partial<Attachment>) =>
  media.map((one) => (one.key === key ? { ...one, ...changes } : one));

/** Describes a photo, or takes in its upload, also when another draft is being written by now. */
export function updateAttachment(key: string, changes: Partial<Attachment>) {
  const holds = ({ parts }: Draft) =>
    parts.some(({ media }) => media.some((one) => one.key === key));
  const found = [...drafts, ...leaving].find(holds);
  if (!found) return;
  changeDraft(found.id, (draft) => ({
    ...draft,
    parts: draft.parts.map((part) => ({
      ...part,
      media: withAttachment(part.media, key, changes),
    })),
  }));
}

/** Puts a draft in front. The one before it comes back when this one is posted, saved or deleted. */
export function openDraft(draft: Draft) {
  const others = drafts.filter((other) => other.id !== draft.id && !isEmptyDraft(other));
  setDrafts([...others, draft]);
  keepOnDevice(draft);
}

/** For a quote, or for words from another app. What was already being written waits behind it. */
export const startDraft = (start: { text?: string; quote?: PlainPost }) =>
  openDraft(newDraft(start));

/** Takes the draft out of the composer. It stays on the device until `forgetDraft`. */
export function sendOff() {
  const draft = currentDraft();
  leaving = [...leaving, draft];
  setDrafts(drafts.slice(0, -1));
  return draft;
}

/** One that was sent off, with the uploads that have arrived since. */
export const readSentOff = (id: string) => leaving.find((draft) => draft.id === id);

/** Puts back one that didn't get where it was going, unless something else is being written by now. */
export function bringBackDraft(draft: Draft) {
  leaving = leaving.filter(({ id }) => id !== draft.id);
  if (isEmptyDraft(currentDraft()) && !currentDraft().quote) openDraft(draft);
  else keepOnDevice(draft);
}

export function forgetDraft(id: string) {
  leaving = leaving.filter((draft) => draft.id !== id);
  deviceStorage.remove(keptName(id));
  unlockDraft(keptName(id));
}

/** For Undo: back where `forgetDraft` took it from. */
export const keepDraftAgain = (kept: KeptDraft) =>
  deviceStorage.write(keptName(kept.draft.id), JSON.stringify(kept));

/** Goes on with what was being written before a reload, or was left behind when a tab closed. */
export async function restoreDrafts(personId: string) {
  const mine = prefixOf(personId);
  if (prefix === mine) return;
  prefix = mine;
  // Someone may have been faster, and then theirs comes first.
  const goOn = (draft: Draft) =>
    setDrafts([draft, ...drafts.filter((other) => !isEmptyDraft(other))]);
  const kept = readKept().map(({ draft }) => draft);
  // Its own first. Right after a reload, the page from before may not have let go of it yet.
  const last = kept.find(({ id }) => id === tabStorage.read(DRAFTS));
  if (last && (await lockDraft(keptName(last.id), RELOAD_MS))) {
    goOn(last);
    return;
  }
  for (const draft of kept)
    if (await lockDraft(keptName(draft.id))) {
      goOn(draft);
      return;
    }
}

/** Left on this device and not open anywhere: for the list of drafts. */
export async function leftBehind() {
  const held = isSecureContext ? ((await navigator.locks.query()).held ?? []) : [];
  const elsewhere = new Set(held.map(({ name }) => name).filter((name) => !locks.has(name ?? "")));
  const busy = new Set([currentDraft(), ...leaving].map(({ id }) => id));
  return readKept().filter(({ draft: { id } }) => !busy.has(id) && !elsewhere.has(keptName(id)));
}
