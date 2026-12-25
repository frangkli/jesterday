import { Dialog } from "@base-ui/react/dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as m from "motion/react-m";
import { type ReactNode, useRef, useState } from "react";

import { PartWords } from "#/features/feed/post.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { SKIPPING, skip, type Skipped } from "#/lib/local.ts";
import { plural } from "#/lib/plural.ts";
import { useLayer } from "#/state/layers.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { Button } from "#/ui/button.tsx";
import { backdropClass, dialogClass } from "#/ui/dialog.tsx";
import { PassingDays } from "#/ui/passing-days.tsx";
import { Day } from "#/ui/time.tsx";

const skipDialog = Dialog.createHandle<number>();
/** Lets days go by, on a developer's machine, and tells what went out meanwhile. */
export const skipDays = (days: number) => skipDialog.openWithPayload(days);

/** How long the days take to go by. What went out is only told after that. */
const ROLL_MS = 1300;
const STEPS = 9;
const SHOWN = 5;

export function SkipDialog() {
  const [isOpen, setOpen] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  useLayer(isOpen, () => skipDialog.close());
  return (
    <Dialog.Root handle={skipDialog} onOpenChange={setOpen}>
      {({ payload: days }) => (
        <Dialog.Portal>
          <Dialog.Backdrop className={backdropClass} />
          <Dialog.Viewport className="fixed inset-0 z-30 grid place-items-center p-4">
            <Dialog.Popup
              ref={popup}
              initialFocus={popup}
              className={cn(dialogClass, "w-full max-w-88 p-5")}
            >
              {days !== undefined && <Skipping days={days} />}
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}

const later = (days: number) => (days === 0 ? "Now" : `${plural(days, "day")} later`);

function Skipping({ days }: { days: number }) {
  const client = useQueryClient();
  const [{ from, to }, setSpan] = useState({ from: 0, to: days });
  const { data, isPending, isError, mutate } = useMutation({
    mutationKey: SKIPPING,
    mutationFn: async () => {
      const [skipped] = await Promise.all([
        skip(days),
        new Promise((resolve) => setTimeout(resolve, ROLL_MS)),
      ]);
      // Everything has another date by now. The page behind this changes while it is out of focus.
      client.removeQueries({ type: "inactive" });
      void client.invalidateQueries();
      return skipped;
    },
  });
  // Once. While developing, React does everything twice to find mistakes.
  const started = useRef(false);
  const start = (element: HTMLElement | null) => {
    if (!element || started.current) return;
    started.current = true;
    mutate();
  };
  const goOn = () => {
    setSpan({ from: to, to: to + days });
    mutate();
  };
  const labels = Array.from({ length: STEPS }, (_, step) =>
    later(from + Math.round((step / (STEPS - 1)) * (to - from))),
  );
  return (
    <div ref={start}>
      <Dialog.Title className="text-22 font-strong tabular-nums">
        <PassingDays key={to} days={labels} side="left" />
      </Dialog.Title>
      <AutoHeight>
        <div aria-live="polite" className="pt-2">
          {isPending ? (
            <p className="text-14 text-ink-3">Posts are going out…</p>
          ) : (
            <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
              {isError && (
                <p className="text-14 text-ink-2">
                  That didn’t work, and no time went by. Is the server still running?
                </p>
              )}
              {data && <WentOut {...data} />}
              <p className="mt-4 text-13 text-ink-3">Only this machine’s data got older.</p>
            </m.div>
          )}
        </div>
      </AutoHeight>
      <div className="mt-5 flex justify-end gap-2 max-tablet:*:flex-1 touch:*:h-11">
        <Button onClick={goOn} disabled={isPending}>
          {isError ? "Try again" : `Skip ${plural(days, "more day")}`}
        </Button>
        <Dialog.Close render={<Button variant="solid">Done</Button>} />
      </div>
    </div>
  );
}

function WentOut({ mine, others }: Skipped) {
  const rest = mine.length - SHOWN;
  let summary: ReactNode = `${plural(others, "post")} by others went out.`;
  if (mine.length > 0) summary = others > 0 ? `So did ${others} by others.` : null;
  else if (others === 0) summary = "Nothing went out.";
  return (
    <>
      {mine.length > 0 && (
        <>
          <p className="text-14 text-ink-2">
            {plural(mine.length, "post")} of yours went out
            {others > 0 ? "." : ", and nothing else."}
          </p>
          <ul className="my-3 border-y border-line py-1.5">
            {mine.slice(0, SHOWN).map(({ what, post, at }) => (
              <li key={`${what} ${post.id}`} className="flex items-baseline gap-4 py-1.5 text-14">
                <span className="min-w-0 grow truncate">
                  <Words what={what} post={post} />
                </span>
                <Day at={at} className="shrink-0 text-13 text-ink-3" />
              </li>
            ))}
            {rest > 0 && <li className="py-1.5 text-14 text-ink-3">and {rest} more</li>}
          </ul>
        </>
      )}
      {summary && <p className="text-14 text-ink-2">{summary}</p>}
    </>
  );
}

function Words({ what, post }: Pick<Skipped["mine"][number], "what" | "post">) {
  if (isGone(post)) return "A post you can’t see";
  if (what === "repost") return `Repost of ${post.author.name}`;
  const [part] = post.parts;
  return <PartWords part={part} />;
}
