import { useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { formatDayShort, formatWhen, formatWhenShort } from "#/lib/dates.ts";
import { MOD } from "#/lib/keys.ts";
import { useIsNarrow, useIsPhone } from "#/lib/use-media.ts";
import { useClock } from "#/state/clock.ts";
import { ChevronDownIcon } from "#/ui/icons.tsx";
import { Reveal } from "#/ui/reveal.tsx";
import { RollingText } from "#/ui/rolling-text.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { DateMenu } from "./date-menu.tsx";

/** From the frame around the date and Post to the edge of the composer, on every side. */
const INSET = 6;
/** Between the composer and the menu that opens under it. */
const GAP = 6;

interface ScheduleControlProps {
  value: Date;
  onChange: (date: Date) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canPost: boolean;
  /** Pressed, and only waiting for photos to arrive. */
  isWaiting: boolean;
  onPost: () => void;
  /** Before anything is written: only words that say when a post would go out. */
  resting: boolean;
  /** Where the keyboard goes when the menu closes. */
  returnTo: () => HTMLElement | null;
}

/** The date and the button that commits to it, in one frame. */
export function ScheduleControl({
  value,
  onChange,
  open,
  onOpenChange,
  canPost,
  isWaiting,
  onPost,
  resting,
  returnTo,
}: ScheduleControlProps) {
  const clock = useClock();
  const isPhone = useIsPhone();
  const isNarrow = useIsNarrow();
  const frame = useRef<HTMLDivElement>(null);
  const format = isNarrow ? formatDayShort : isPhone ? formatWhenShort : formatWhen;
  const label = format(value, clock);
  return (
    <div
      ref={frame}
      className={cn(
        "flex h-9 min-w-0 rounded-[10px] p-[3px] transition-[background-color,padding] duration-200 ease-soft max-tablet:h-12 max-tablet:rounded-[14px] max-tablet:p-1",
        resting ? "pr-0" : "bg-fill",
      )}
    >
      <DateMenu
        open={open}
        onOpenChange={onOpenChange}
        value={value}
        onChange={onChange}
        anchor={frame}
        align="end"
        // Under the composer, on the same right edge. Or over it, above the sentence with the date.
        below={{ side: INSET + GAP, align: -INSET }}
        above={{ side: 44, align: 0 }}
        returnTo={returnTo}
        trigger={
          <button
            type="button"
            aria-label={`Goes out ${formatWhen(value, clock)}. Change the date`}
            aria-expanded={open}
            className={cn(
              "press hit flex min-w-0 items-center rounded-[7px] pr-1.5 pl-2.5 text-14 select-none focus-visible:z-1 focus-visible:-outline-offset-2 max-tablet:rounded-[10px] max-tablet:pl-3 max-tablet:text-15",
              resting && !open ? "text-ink-3 hover:text-ink" : "text-ink",
              open ? "bg-fill" : !resting && "hover:bg-fill",
            )}
          >
            <Reveal show={resting}>Goes out </Reveal>
            <span data-date className="font-medium">
              <RollingText>{label}</RollingText>
            </span>
            <ChevronDownIcon
              className={cn(
                "ml-0.5 shrink-0 text-ink-3 transition-[rotate] duration-200 ease-out",
                open && "rotate-180",
              )}
            />
          </button>
        }
      />
      <Reveal show={!resting}>
        <Tooltip label="Post" shortcut={`${MOD} ↵`}>
          <button
            type="button"
            disabled={!canPost || isWaiting}
            onClick={onPost}
            className={cn(
              "press hit ml-0.5 rounded-[7px] px-3 text-14 font-medium select-none max-tablet:rounded-[10px] max-tablet:px-4.5 max-tablet:text-15 max-[359px]:px-3.5",
              canPost && !isWaiting
                ? "bg-solid text-on-solid shadow-solid hover:bg-solid-hover"
                : "bg-transparent text-ink-3/70",
            )}
          >
            <RollingText>{isWaiting ? "Uploading…" : "Post"}</RollingText>
          </button>
        </Tooltip>
      </Reveal>
    </div>
  );
}
