import { cn } from "#/lib/cn.ts";
import { formatDayShort, monthFromNow } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { useClock } from "#/state/clock.ts";
import { useCompose } from "#/state/compose.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { ChevronDownIcon } from "#/ui/icons.tsx";

/**
 * The composer in the feed while nobody writes in it. It is part of the first HTML and needs no
 * code of its own, so the real one can be fetched when someone reaches for it.
 */
export function InlineComposer({ className }: { className?: string }) {
  const { person } = useMe();
  const clock = useClock();
  const compose = useCompose();
  if (!person) return null;
  return (
    <button
      type="button"
      onClick={() => compose.open()}
      className={cn(
        "relative flex h-12 w-full cursor-text items-center rounded-2xl bg-raised pr-4 pl-13 text-left shadow-raised select-none",
        className,
      )}
    >
      <Avatar person={person} size={24} className="absolute! left-4" />
      <span className="grow text-16 text-ink-3">Write something</span>
      <span className="flex items-center gap-1 text-14 text-ink-3">
        <span>
          Goes out{" "}
          <span className="font-medium text-ink-2">
            {formatDayShort(monthFromNow(clock), clock)}
          </span>
        </span>
        <ChevronDownIcon />
      </span>
    </button>
  );
}
