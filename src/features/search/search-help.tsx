import { cn } from "#/lib/cn.ts";

/** What the server understands, see `search.posts` in the contract. */
const WAYS = [
  ["written:2026-06", "written in this month"],
  ["“four forks”", "exactly these words"],
  ["-bread", "without this word"],
  ["bread OR soup", "one or the other"],
  ["from:martaruiz", "by one person"],
  ["to:martaruiz", "replies to one person"],
  ["filter:follows", "by people you follow"],
  ["filter:media", "with photos or a video"],
  ["filter:replies", "replies instead of posts"],
  ["min_faves:50", "with 50 likes or more"],
  ["since:2026-12-01", "out on this day or later"],
  ["until:2026-12-24", "out before this day"],
] as const;

/** For whoever wants to look closer. Nobody has to know it. */
export const SearchHelp = ({ className }: { className?: string }) => (
  <dl className={cn("text-13", className)}>
    {WAYS.map(([example, meaning]) => (
      <div key={example} className="flex items-baseline justify-between gap-4 py-1.5">
        <dt className="shrink-0 text-ink-2">{example}</dt>
        <dd className="text-right text-ink-3">{meaning}</dd>
      </div>
    ))}
  </dl>
);
