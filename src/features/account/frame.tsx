import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useKeptWords } from "#/features/home/kept-words.ts";
import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDay, monthFromNow } from "#/lib/dates.ts";
import { Wordmark } from "#/ui/logo.tsx";

interface AccountFrameProps {
  /** Which of the first steps this is, such as "1 of 3". Left out for signing in. */
  step?: string;
  children: ReactNode;
}

/** The narrow page for signing in and for the first steps after it. */
export function AccountFrame({ step, children }: AccountFrameProps) {
  const words = useKeptWords();
  return (
    <main className="min-h-dvh overflow-x-clip pt-[clamp(--spacing(5),12vh,--spacing(34))] pb-16">
      <div className="mx-auto max-w-100 px-6 max-tablet:px-5">
        <div className="mb-10 flex items-center justify-between text-14 text-ink-3">
          <Link to="/" aria-label="jesterday, home" className="rounded-md">
            <Wordmark className="h-5.75 w-auto text-ink" />
          </Link>
          {step}
        </div>
        {/* A step has a field below it, and on a phone the keyboard. */}
        {words && <KeptLine words={words} isShort={step !== undefined} />}
        {children}
      </div>
    </main>
  );
}

/** What they wrote on the welcome page, still there and still for the same day. */
function KeptLine({ words, isShort }: { words: string; isShort: boolean }) {
  const clock = useClock();
  return (
    <p
      className={cn(
        "mb-8 flex items-baseline justify-between gap-6 border-y border-line text-16",
        isShort ? "py-3" : "py-4",
      )}
    >
      <span
        dir="auto"
        className={cn(
          "min-w-0 text-pretty wrap-anywhere",
          isShort ? "line-clamp-1" : "line-clamp-4",
        )}
        style={{ viewTransitionName: "line" }}
      >
        {words}
      </span>
      <span className="shrink-0 text-14 text-ink-3">{formatDay(monthFromNow(clock), clock)}</span>
    </p>
  );
}

/** What a step is about, and one or two sentences below it. */
export const StepTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-6">
    <h1 className="text-22 font-strong text-balance">{title}</h1>
    {children && <p className="mt-1.5 text-15 text-pretty text-ink-2">{children}</p>}
  </div>
);
