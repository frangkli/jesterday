import { createContext, use } from "react";

import { isGone } from "#/lib/cache.ts";
import type { SentReply } from "#/lib/replies.ts";
import type { Gone, Post } from "#/shared/contract.ts";

export interface ReplyItem {
  post: Post | Gone;
  /** What continues it in place, usually the author answering. */
  below: (Post | Gone)[];
  /** How many more there are below that. */
  more: number;
}

/** What you answered since the site was opened, anywhere. */
export const SentReplies = createContext<SentReply[]>([]);

/** One reply in a chain. */
export interface ChainLink {
  post: Post | Gone;
  /** Whether there are answers to it, here or a press away. */
  hasAnswers: boolean;
  /** Whether the line goes on to something else. */
  goesOn: boolean;
  /** Says whom it answers, when that isn't right above it. */
  isApart: boolean;
  /** How many answers to it aren't shown. */
  unseen: number;
}

export interface Chain {
  /** A reply, what continues it, and then what you just answered to any of these. */
  chain: ChainLink[];
  /** How many more answers there are to all of them. */
  more: number;
}

export const isDeleted = (post: Post | Gone) => isGone(post) && post.gone === "deleted";
// Live events keep the numbers of every post current, so a new answer shows up here as well.
const answersTo = (post: Post | Gone) => (isGone(post) ? 0 : post.counts.replies);

/** Which replies are held together by a line, and what is missing between them. */
export function useChain({ post: first, below, more }: ReplyItem): Chain {
  const links = [first, ...below].map((post, index, all) => ({
    post,
    to: all[index - 1]?.id,
    answers: answersTo(post),
  }));
  const find = (id: string) => links.find(({ post }) => post.id === id);
  for (const { to, reply, replies = 0 } of use(SentReplies)) {
    const answered = find(to);
    if (!answered || find(reply.id)) continue;
    answered.answers = Math.max(answered.answers, replies);
    links.push({ post: reply, to, answers: answersTo(reply) });
  }

  const seen = (id: string) => links.filter(({ post, to }) => to === id && !isDeleted(post)).length;
  const unseen = links.map(({ post, answers }) => Math.max(0, answers - seen(post.id)));
  // Only the server knows how many there are to a deleted one.
  if (!isGone(first)) more = unseen.reduce((sum, number) => sum + number, 0);
  const chain = links.map(({ post, to }, index) => ({
    post,
    hasAnswers: seen(post.id) > 0 || (index === 0 && more > 0),
    goesOn: more > 0 || links.slice(index + 1).some((next) => !isDeleted(next.post)),
    isApart: index > 0 && to !== links[index - 1]?.post.id,
    unseen: unseen[index] ?? 0,
  }));
  return { chain, more };
}
