import { useSyncExternalStore } from "react";

import { tabStorage } from "#/lib/storage.ts";

import type { Attachment } from "./draft.ts";

export interface ReplyDraft {
  text: string;
  media: Attachment[];
  /** The link whose preview was closed. */
  closedLink: string | null;
  /**
   * What it was sent as when no answer came. It may have arrived all the same, and sent again as it
   * is, it is still one reply.
   */
  id: string | null;
}

export const EMPTY_REPLY: ReplyDraft = { text: "", media: [], closedLink: null, id: null };

const nameOf = (postId: string) => `reply-1 ${postId}`;
/** Answers that aren't sent yet, by the post they are for. */
const drafts = new Map<string, ReplyDraft>();
const listeners = new Set<() => void>();

/** The words also survive a reload. Photos don't, because their files are gone by then. */
export function readReply(postId: string) {
  const known = drafts.get(postId);
  if (known) return known;
  const draft: ReplyDraft = {
    ...EMPTY_REPLY,
    ...JSON.parse(tabStorage.read(nameOf(postId)) ?? "{}"),
  };
  drafts.set(postId, draft);
  return draft;
}

function keep(postId: string, { text, id }: ReplyDraft) {
  if (text) tabStorage.write(nameOf(postId), JSON.stringify({ text, id }));
  else tabStorage.remove(nameOf(postId));
}

function show(postId: string, draft: ReplyDraft) {
  drafts.set(postId, draft);
  for (const listener of listeners) listener();
}

/** With other words in it, it is another reply. */
export function updateReply(postId: string, change: (draft: ReplyDraft) => Partial<ReplyDraft>) {
  const draft = readReply(postId);
  const next = { ...draft, id: null, ...change(draft) };
  keep(postId, next);
  show(postId, next);
}

const isEmpty = ({ text, media }: ReplyDraft) => text === "" && media.length === 0;

/** Empties the field. The words stay with the tab until `forgetReply`, in case it is loaded again. */
export function sendOffReply(postId: string, id: string) {
  const sent = { ...readReply(postId), id };
  keep(postId, sent);
  show(postId, EMPTY_REPLY);
  return sent;
}

/** The server has what was sent. */
export function forgetReply(postId: string) {
  if (isEmpty(readReply(postId))) tabStorage.remove(nameOf(postId));
}

/** Puts back what didn't get there, before anything that was written since. */
export const bringBackReply = (postId: string, sent: ReplyDraft) =>
  updateReply(postId, (now) =>
    isEmpty(now)
      ? sent
      : {
          text: [sent.text, now.text].filter(Boolean).join("\n\n"),
          media: [...sent.media, ...now.media],
        },
  );

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What is written so far, on the page of a post and in the dialog alike. */
export const useReplyDraft = (postId: string) =>
  useSyncExternalStore(
    subscribe,
    () => readReply(postId),
    () => EMPTY_REPLY,
  );
