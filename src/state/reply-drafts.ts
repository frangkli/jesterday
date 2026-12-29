import * as z from "zod/mini";

import { createOutside } from "#/lib/outside.ts";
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
  sentAs: SentAs | null;
}

const SentAs = z.object({
  id: z.string(),
  /** How many replies there are with this one. */
  replies: z.number(),
});
export type SentAs = z.infer<typeof SentAs>;

/** The words also survive a reload. Photos don't, because their files are gone by then. */
const KeptReply = z.object({ text: z.string(), sentAs: z.catch(z.nullable(SentAs), null) });

const EMPTY_REPLY: ReplyDraft = { text: "", media: [], closedLink: null, sentAs: null };

const replyName = (postId: string) => `reply-1 ${postId}`;
/** Answers that aren't sent yet, by the post they are for. */
const replyDrafts = new Map<string, ReplyDraft>();
const repliesShown = createOutside();

export function readReply(postId: string) {
  const known = replyDrafts.get(postId);
  if (known) return known;
  const draft: ReplyDraft = { ...EMPTY_REPLY, ...tabStorage.readAs(KeptReply, replyName(postId)) };
  replyDrafts.set(postId, draft);
  return draft;
}

function keepReply(postId: string, { text, sentAs }: ReplyDraft) {
  if (text) tabStorage.write(replyName(postId), JSON.stringify({ text, sentAs }));
  else tabStorage.remove(replyName(postId));
}

function showReply(postId: string, draft: ReplyDraft) {
  replyDrafts.set(postId, draft);
  repliesShown.changed();
}

/** With other words in it, it is another reply. */
export function updateReply(postId: string, change: (draft: ReplyDraft) => Partial<ReplyDraft>) {
  const draft = readReply(postId);
  const next = { ...draft, sentAs: null, ...change(draft) };
  keepReply(postId, next);
  showReply(postId, next);
}

const isEmptyReply = ({ text, media }: ReplyDraft) => text === "" && media.length === 0;

/** Empties the field. The words stay with the tab until `forgetReply`, in case it is loaded again. */
export function sendOffReply(postId: string, sentAs: SentAs) {
  const sent = { ...readReply(postId), sentAs };
  keepReply(postId, sent);
  showReply(postId, EMPTY_REPLY);
  return sent;
}

/** The server has what was sent. */
export function forgetReply(postId: string) {
  if (isEmptyReply(readReply(postId))) tabStorage.remove(replyName(postId));
}

/** Puts back what didn't get there, before anything that was written since. */
export const bringBackReply = (postId: string, sent: ReplyDraft) =>
  updateReply(postId, (now) =>
    isEmptyReply(now)
      ? sent
      : {
          text: [sent.text, now.text].filter(Boolean).join("\n\n"),
          media: [...sent.media, ...now.media],
        },
  );

/** What is written so far, on the page of a post and in the dialog alike. */
export const useReplyDraft = (postId: string) =>
  repliesShown.useValue(() => readReply(postId), EMPTY_REPLY);
