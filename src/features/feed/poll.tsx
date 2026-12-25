import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useState } from "react";

import { cn } from "#/lib/cn.ts";
import { formatLeft } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { quick, settle } from "#/lib/motion.ts";
import { useVote } from "#/lib/posts.ts";
import type { PlainPost, Poll } from "#/shared/contract.ts";
import { useClock } from "#/state/clock.ts";
import { Count } from "#/ui/count.tsx";
import { CheckIcon } from "#/ui/icons.tsx";

/** Whole percentages that add up to 100. The rounding goes to whoever is closest to the next one. */
function percentages(votes: number[]) {
  const total = votes.reduce((sum, count) => sum + count, 0);
  if (total === 0) return votes.map(() => 0);
  const exact = votes.map((count) => (count / total) * 100);
  const missing = 100 - exact.reduce((sum, share) => sum + Math.floor(share), 0);
  const closest = new Set(
    exact
      .map((share, index) => ({ index, rest: share % 1 }))
      .toSorted((a, b) => b.rest - a.rest)
      .slice(0, missing)
      .map(({ index }) => index),
  );
  return exact.map((share, index) => Math.floor(share) + (closest.has(index) ? 1 : 0));
}

interface PollViewProps {
  post: PlainPost;
  poll: Poll;
  className?: string;
}

/** The answers keep their size and place when they turn into results. */
export function PollView({ post, poll, className }: PollViewProps) {
  const { person: me } = useMe();
  const vote = useVote();
  const { options, choice, closed } = poll;
  // The results come with the server's answer. Until then, only your own choice is marked.
  const counted = options.reduce((sum, { votes }) => sum + votes, 0);
  const hasResults = closed || post.author.id === me?.id || (choice !== null && counted > 0);
  const { now, timeZone } = useClock();
  const isOver = closed || (poll.closesAt !== null && new Date(poll.closesAt) <= now);
  const canVote = !hasResults && choice === null && post.publishedAt !== null && !isOver;
  // Results that were there from the start are simply there.
  const [hadResults] = useState(hasResults);
  const shares = percentages(options.map(({ votes }) => votes));

  let ending = "Final result";
  // The clock starts when the post goes out.
  if (poll.closesAt === null) ending = "Not open yet";
  else if (!isOver) ending = formatLeft(new Date(poll.closesAt), { now, timeZone });

  return (
    <div className={className}>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Poll">
        {options.map(({ label }, index) => {
          const share = shares[index] ?? 0;
          const isMine = choice === index;
          return (
            <button
              // Two answers can say the same, and they never change places.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              type="button"
              disabled={!canVote}
              onClick={() => vote(post, index)}
              className={cn(
                "press relative flex h-9 items-center overflow-clip rounded-[10px] px-3 text-left text-14 select-none touch:h-11",
                // Something to press has an edge. A result is a filled bar.
                hasResults
                  ? "bg-track"
                  : "font-medium shadow-[inset_0_0_0_1px_var(--ring-strong)] enabled:hover:bg-fill forced-colors:border",
                isMine && "font-strong",
              )}
            >
              {hasResults && (
                <m.span
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-r-[3px] forced-colors:border",
                    isMine ? "bg-share-mine" : "bg-share",
                  )}
                  initial={!hadResults && { width: "0%" }}
                  animate={{ width: `${Math.max(share, counted > 0 ? 2 : 0)}%` }}
                  transition={settle}
                />
              )}
              <span className="relative truncate">{label}</span>
              <AnimatePresence initial={false}>
                {isMine && (
                  <m.span
                    className="relative ml-1.5"
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={quick}
                  >
                    <CheckIcon />
                    <span className="sr-only">Your answer</span>
                  </m.span>
                )}
              </AnimatePresence>
              {hasResults && (
                <m.span
                  className="relative ml-auto flex pl-3 tabular-nums"
                  initial={!hadResults && { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={quick}
                >
                  {share}%
                </m.span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-13 text-ink-3">
        <Count value={poll.total} /> {poll.total === 1 ? "vote" : "votes"} · {ending}
      </p>
    </div>
  );
}
