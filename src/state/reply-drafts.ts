import { useSyncExternalStore } from "react";

import { tabStorage } from "#/lib/storage.ts";

import type { Attachment } from "./draft.ts";

export interface ReplyDraft {
  text: string;
  media: Attachment[];
  /** The link whose preview was closed. */
  closedLink: string | null;
}

export const EMPTY_REPLY: ReplyDraft = { text: "", media: [], closedLink: null };

const nameOf = (postId: string) => `reply ${postId}`;
/** Answers that aren't sent yet, by the post they are for. */
const drafts = new Map<string, ReplyDraft>();
const listeners = new Set<() => void>();

/** The words also survive a reload. Photos don't, because their files are gone by then. */
export function readReply(postId: string) {
  const known = drafts.get(postId);
  if (known) return known;
  const text = tabStorage.read(nameOf(postId));
  const draft = text ? { ...EMPTY_REPLY, text } : EMPTY_REPLY;
  drafts.set(postId, draft);
  return draft;
}

export function updateReply(postId: string, change: (draft: ReplyDraft) => Partial<ReplyDraft>) {
  const draft = readReply(postId);
  const next = { ...draft, ...change(draft) };
  drafts.set(postId, next);
  if (next.text) tabStorage.write(nameOf(postId), next.text);
  else tabStorage.remove(nameOf(postId));
  for (const listener of listeners) listener();
}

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
