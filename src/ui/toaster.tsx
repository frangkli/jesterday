import { Toast } from "@base-ui/react/toast";

import { cn } from "#/lib/cn.ts";
import { formatDay, formatDayShort, formatWait } from "#/lib/dates.ts";
import { manager, type Wait } from "#/lib/toast.ts";
import { useCovered } from "#/lib/use-visible-area.ts";

import { CheckIcon } from "./icons.tsx";
import { Rolling } from "./rolling-text.tsx";
import { WaitLine } from "./wait-line.tsx";

/** Between one and the next, in pixels. */
const GAP = 8;

interface ToasterProps {
  /** Above what a phone says at the bottom about when a post goes out and who can answer it. */
  isRaised: boolean;
}

export function Toaster({ isRaised }: ToasterProps) {
  const covered = useCovered();
  return (
    <Toast.Provider limit={3} toastManager={manager}>
      <Toast.Portal>
        <Toast.Viewport
          style={{ marginBottom: covered }}
          className={cn(
            // Centred on the feed, not on the window.
            "page-grid pointer-events-none fixed inset-x-0 bottom-[max(--spacing(6),env(safe-area-inset-bottom))] z-50 h-12",
            isRaised
              ? "max-tablet:bottom-[calc(--spacing(36)+env(safe-area-inset-bottom))]"
              : "max-tablet:bottom-[calc(--spacing(22)+env(safe-area-inset-bottom))]",
          )}
        >
          <div className="relative flex justify-center tablet:col-start-2">
            <Toasts />
          </div>
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function Toasts() {
  const { toasts } = Toast.useToastManager<{ wait?: Wait }>();
  return toasts.map((shown, index) => {
    // It always is, see toast.ts.
    const words = typeof shown.title === "string" ? shown.title : "";
    // New ones come first, and stand on top of the others. So none moves away from under a finger.
    const below = toasts
      .slice(index + 1)
      .reduce((sum, { height, limited }) => sum + (height && !limited ? height + GAP : 0), 0);
    return (
      <Toast.Root
        key={shown.id}
        toast={shown}
        aria-label={words}
        // Page shortcuts stop for dialogs, but a line about what just happened is not one.
        data-toast
        swipeDirection={["down", "left", "right"]}
        style={{ bottom: below }}
        className={cn(
          "pointer-events-auto absolute rounded-[14px] bg-floating shadow-floating outline-none select-none",
          // While it follows a finger, Base UI writes the transform itself.
          "transform-[translate(var(--toast-swipe-movement-x),var(--toast-swipe-movement-y))]",
          "transition-[bottom,transform,translate,opacity,scale] duration-360 ease-out data-swiping:duration-0",
          "data-starting-style:translate-y-4 data-starting-style:scale-95 data-starting-style:opacity-0",
          "data-ending-style:translate-y-2 data-ending-style:scale-97 data-ending-style:opacity-0 data-ending-style:duration-180",
          "data-limited:pointer-events-none data-limited:opacity-0",
          // On a phone the sheet it was written on first has to be out of the way.
          shown.data?.wait && "max-tablet:not-data-ending-style:not-data-swiping:delay-220",
        )}
      >
        <Rolling name={words} hold="center">
          <span
            className={cn(
              "flex max-w-[calc(100vw---spacing(6))] items-center",
              shown.data?.wait ? "w-105 gap-1 py-2.5 pl-4" : "h-12 gap-2.5 pl-4",
              shown.actionProps ? "pr-1.5" : "pr-4",
            )}
          >
            {shown.data?.wait ? (
              <WaitCard wait={shown.data.wait} />
            ) : (
              <>
                {shown.type === "done" && <CheckIcon className="shrink-0 text-ink" />}
                <span className="line-clamp-2 text-14 text-pretty text-ink">{words}</span>
              </>
            )}
            {shown.actionProps && (
              // Not a Toast.Action, which would show the next one's words while this one leaves.
              <button
                type="button"
                {...shown.actionProps}
                className="press hit ml-1.5 h-9 shrink-0 rounded-lg px-3 text-14 font-medium text-ink hover:bg-fill"
              />
            )}
          </span>
        </Rolling>
      </Toast.Root>
    );
  });
}

/** The words, and under them the days between writing and reading. */
function WaitCard({ wait: { words, writtenAt, dueAt, isOver, clock } }: { wait: Wait }) {
  return (
    <span className="min-w-0 grow">
      <span dir="auto" className="block truncate text-14 font-medium text-ink">
        {words}
      </span>
      <span className="mt-0.5 flex items-center gap-2.5 text-13 whitespace-nowrap text-ink-2">
        {isOver ? formatDay(writtenAt, clock) : "Today"}
        <WaitLine draws over={isOver ? 1 : 0} className="grow text-ink-3">
          {formatWait(writtenAt, dueAt, clock)}
        </WaitLine>
        <span className="text-ink">{isOver ? "Today" : formatDayShort(dueAt, clock)}</span>
      </span>
    </span>
  );
}
