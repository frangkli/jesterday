import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import type { Gone, Media, Person, PlainPost, Post } from "#/shared/contract.ts";

import { api } from "./api.ts";
import { changePost } from "./cache.ts";
import { type Outcome, usePendingChanges, useSend } from "./changes.ts";
import { readMe } from "./me.ts";
import { type PostChange, postKey } from "./posts.ts";

/* Your own answers. They are the one thing you write that goes out at once. */

/** What someone wrote as an answer. */
export interface NewReply {
  id: string;
  text: string;
  media: Media[];
  /** Its writer closed the preview of the link in it. */
  noLink: boolean;
  /** How many answers there are with this one. */
  replies: number;
}

/** An answer of yours, for showing it where it belongs until the page is loaded again. */
export interface SentReply {
  /** What it answers. */
  to: string;
  reply: Post | Gone;
  /** Only while it is on its way. */
  replies?: number;
}

/**
 * What you answered since the site was opened, oldest first. Nobody is asked for it, but it is in the
 * cache, so likes and deletions reach it.
 */
const sentQuery = queryOptions<SentReply[]>({ queryKey: ["sent replies"], queryFn: skipToken });

/** The answer as everyone will see it, before the server has it. */
function toPost(post: PlainPost, { id, text, media }: NewReply, author: Person): Post {
  const now = new Date().toISOString();
  return {
    id,
    author,
    kind: "reply",
    parts: [{ text, media, poll: null, link: null }],
    partCount: 1,
    writtenAt: now,
    dueAt: now,
    publishedAt: now,
    replyTo: { id: post.id, rootId: post.replyTo?.rootId ?? post.id, author: post.author },
    replyPolicy: post.replyPolicy,
    canReply: true,
    sensitive: false,
    tagged: [],
    counts: { replies: 0, reposts: 0, quotes: 0, likes: 0, saves: 0, views: 0 },
    mine: { liked: false, saved: false, repost: null, pinned: false, muted: false },
    quote: null,
  };
}

/** What was written is lost here, so `onError` has to bring it back. */
export function useReply() {
  const send = useSend();
  return (post: PlainPost, written: NewReply, { onDone, onError }: Outcome) =>
    send((change, client) => {
      const author = readMe(client)?.person;
      if (!author) return;
      const { replies, ...body } = written;
      change(
        { kind: "reply", to: post.id, reply: toPost(post, written, author), replies },
        {
          mutationKey: postKey(post.id),
          scope: { id: `reply ${post.id}` },
          mutationFn: () =>
            api.posts.reply({
              ...body,
              postId: post.id,
              media: body.media.map(({ id, alt }) => ({ id, alt })),
            }),
          onSuccess: (reply) => {
            client.setQueryData(sentQuery.queryKey, (sent = []) => [
              ...sent,
              { to: post.id, reply },
            ]);
            // A live event may have counted it already.
            changePost(client, post.id, ({ counts, ...cached }) => ({
              ...cached,
              counts: { ...counts, replies: Math.max(counts.replies, replies) },
            }));
            onDone();
          },
          onError,
        },
      );
    });
}

/** Everything you answered, with what is still on its way at the end. */
export function useSentReplies(): SentReply[] {
  const { data: sent = [] } = useQuery(sentQuery);
  const sending = usePendingChanges<PostChange>(["post"]).filter(
    (change) => change.kind === "reply",
  );
  const isThere = new Set(sent.map(({ reply }) => reply.id));
  return [...sent, ...sending.filter(({ reply }) => !isThere.has(reply.id))];
}
