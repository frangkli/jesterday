import { useEffect, useState } from "react";

import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDayShort, monthFromNow } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { explain } from "#/lib/query-client.ts";
import { toast } from "#/lib/toast.ts";
import { useCompose } from "#/state/compose.tsx";
import { restoreDrafts } from "#/state/draft.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { ChevronDownIcon } from "#/ui/icons.tsx";

/** With whatever was being written when the page was closed. */
async function loadComposer(personId: string) {
  const [{ Composer }] = await Promise.all([import("./composer.tsx"), restoreDrafts(personId)]);
  return { Composer };
}

const box =
  "rounded-2xl bg-raised shadow-raised transition-shadow duration-200 ease-soft focus-within:shadow-raised-focus";

/**
 * The composer in the feed. What is in the first HTML only looks like one: the real one comes right
 * after, because there is a lot in it that nobody needs in order to read.
 */
export function InlineComposer({ className }: { className?: string }) {
  const { person } = useMe();
  const { isOpen } = useCompose();
  const [loaded, setLoaded] = useState<Awaited<ReturnType<typeof loadComposer>>>();
  const personId = person?.id;
  const [wasPressed, setPressed] = useState(false);

  useEffect(() => {
    // If it doesn't come, pressing it asks again.
    if (personId) loadComposer(personId).then(setLoaded, () => {});
  }, [personId]);

  const press = async () => {
    if (!personId) return;
    setPressed(true);
    try {
      setLoaded(await loadComposer(personId));
    } catch (error) {
      toast(explain(error, "This didn’t load."), undefined, "note");
    }
  };

  if (!person) return null;
  return (
    <div className={className}>
      {loaded ? (
        <loaded.Composer place="inline" paused={isOpen} autoFocus={wasPressed} className={box} />
      ) : (
        <Resting person={person} onPress={() => void press()} />
      )}
    </div>
  );
}

interface RestingProps {
  person: { name: string; avatar: string | null };
  onPress: () => void;
}

function Resting({ person, onPress }: RestingProps) {
  const clock = useClock();
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        box,
        "relative flex h-12 w-full cursor-text items-center pr-3 pl-13 text-left select-none",
      )}
    >
      <Avatar person={person} size={24} className="absolute! left-4" />
      <span className="grow text-16 text-ink-3">Write something</span>
      <span className="flex items-center text-14 text-ink-3">
        Goes out&nbsp;
        <span className="font-medium">{formatDayShort(monthFromNow(clock), clock)}</span>
        <ChevronDownIcon className="ml-0.5" />
      </span>
    </button>
  );
}
