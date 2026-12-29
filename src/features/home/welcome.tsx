import { Link, useRouter } from "@tanstack/react-router";
import * as m from "motion/react-m";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";

import { postLink } from "#/features/feed/row.tsx";
import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDay, monthFromNow } from "#/lib/dates.ts";
import { focusAtEnd } from "#/lib/focus-at-end.ts";
import { quick } from "#/lib/motion.ts";
import { useTypedEarly } from "#/lib/typed-early.ts";
import { isBlank, MAX_WEIGHT } from "#/shared/text.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";
import { Wordmark } from "#/ui/logo.tsx";
import { PassingDays } from "#/ui/passing-days.tsx";

import type { Arrival } from "./arrivals.ts";
import { keepWords, useKeptWords } from "./kept-words.ts";

/** How many days are named while a date runs on to a later one. */
const STEPS = 9;
/** When a date has all but come to rest, and the words of that day come up. */
const ROLL_MS = 950;
/** The lines start one after the other, once the eye has found them. */
const FIRST_MS = 250;
const NEXT_MS = 130;

/** The dates run once. Whoever comes back finds the page as they left it. */
let haveRun = false;

function usePassing(from: Date, to: Date) {
  const clock = useClock();
  const [run] = useState(() => !haveRun);
  const name = (date: Date) => {
    const day = formatDay(date, clock);
    return day === formatDay(clock.now, clock) ? "Today" : day;
  };
  const days = Array.from({ length: STEPS }, (_, step) => {
    const share = step / (STEPS - 1);
    return name(new Date(from.getTime() + share * (to.getTime() - from.getTime())));
  });
  return { days: run ? days : days.slice(-1), first: days[0], run };
}

/** The day it was written, the words, and the day people read them. Under each other on a phone. */
const columns =
  "grid grid-cols-[--spacing(28)_minmax(0,1fr)_--spacing(28)] items-baseline gap-x-4 max-tablet:grid-cols-2 max-tablet:gap-y-1";
const wordsCell = "max-tablet:order-1 max-tablet:col-span-2";
const largeText = "text-22 tracking-[-0.018em] max-tablet:text-18";
const dateText = "text-22 tracking-[-0.018em] max-tablet:text-15 max-tablet:tracking-normal";

/**
 * What someone sees who isn't signed in. It shows the one idea instead of explaining it: lines that
 * others wrote a while ago and that arrive today, and a line of your own that arrives in a month.
 */
export function Welcome({ arrivals }: { arrivals: Arrival[] }) {
  useEffect(() => {
    haveRun = true;
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-236 flex-col px-6 max-tablet:px-5">
      <header className="flex h-19 shrink-0 items-center justify-between max-tablet:h-16">
        <Wordmark className="h-6.5 w-auto" />
        <Link
          to="/sign-in"
          className="press hit flex h-9 items-center rounded-lg bg-solid px-3.5 text-14 font-medium text-on-solid shadow-solid select-none hover:bg-solid-hover max-tablet:h-10"
        >
          Join or sign in
        </Link>
      </header>
      <h1 className="mt-[clamp(--spacing(7),10vh,--spacing(26))] text-40 font-strong text-balance max-tablet:text-28">
        Write something today. People read it in a month.
      </h1>
      <div aria-hidden className={cn(columns, "mt-10 pb-2.5 text-14 text-ink-3 max-tablet:mt-7")}>
        <span>Written</span>
        <span className="col-start-3 text-right max-tablet:col-start-2">Read</span>
      </div>
      <ul>
        <li>
          <YourLine />
        </li>
        {arrivals.map((arrival, index) => (
          <li key={arrival.id}>
            <ArrivedLine arrival={arrival} delay={FIRST_MS + (index + 1) * NEXT_MS} />
          </li>
        ))}
      </ul>
      <p className="*:hit my-10 flex gap-6 text-14 text-ink-3 *:rounded-[3px] *:hover-fade *:hover:text-ink">
        <Link to="/about">How it works</Link>
        <Link to="/search">Look around</Link>
      </p>
    </main>
  );
}

function ArrivedLine({ arrival, delay }: { arrival: Arrival; delay: number }) {
  const { author, text, writtenAt, publishedAt } = arrival;
  const { days, first, run } = usePassing(new Date(writtenAt), new Date(publishedAt));
  return (
    <Link
      {...postLink(arrival)}
      className={cn(
        columns,
        "press group/line border-t border-line py-5 active:scale-100! max-tablet:py-4",
      )}
    >
      <span className={cn(dateText, "text-ink-3")}>
        <span className="sr-only">Written </span>
        {first}
      </span>
      <span className={cn(wordsCell, largeText, "text-pretty wrap-anywhere")}>
        <span
          dir="auto"
          className={cn(run && "comes-up")}
          style={{ animationDelay: `${delay + ROLL_MS}ms` }}
        >
          {text}
        </span>{" "}
        <span className="ml-1 text-15 tracking-normal whitespace-nowrap text-ink-3 hover-fade group-hover/line:text-ink group-hover/line:duration-0">
          <Avatar
            person={author}
            size={20}
            className="mr-1.5 inline-block! align-[--spacing(-1.25)]"
          />
          {author.name}
        </span>
      </span>
      <span className={cn(dateText, "text-right text-ink-3")}>
        <span className="sr-only">Read </span>
        <PassingDays days={days} delay={delay} />
      </span>
    </Link>
  );
}

const PLACEHOLDER = "Write something";

function YourLine() {
  const clock = useClock();
  const router = useRouter();
  const [typed, setTyped] = useState<string>();
  // Whoever comes back from the sign-in page without signing in finds their line again.
  const kept = useKeptWords();
  const words = typed ?? kept;
  const field = useRef<HTMLTextAreaElement>(null);
  const hasWords = !isBlank(words);
  const { days, first } = usePassing(clock.now, monthFromNow(clock));

  useTypedEarly(field, setTyped);
  useEffect(() => {
    // On a phone this would open the keyboard over everything else.
    if (matchMedia("(hover: hover)").matches) field.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (hasWords) void router.preloadRoute({ to: "/sign-in" });
  }, [hasWords, router]);

  const post = (event?: FormEvent) => {
    event?.preventDefault();
    if (!hasWords) {
      field.current?.focus();
      return;
    }
    keepWords(words.trim());
    void router.navigate({ to: "/sign-in" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    post();
  };

  return (
    <form
      onSubmit={post}
      // The field is only as wide as its words, and looks as wide as the page.
      onClick={({ target }) => {
        if (target instanceof Element && !target.closest("button, textarea"))
          focusAtEnd(field.current);
      }}
      className={cn(columns, "cursor-text border-t border-line py-5 max-tablet:py-4")}
    >
      <span className={cn(dateText, "text-ink-3")}>{first}</span>
      <div className={wordsCell}>
        <div
          // As wide as the words, so they keep their shape on the way to the next page.
          className={cn("grid w-fit max-w-full grid-cols-[minmax(0,1fr)]", largeText)}
          style={{ viewTransitionName: "line" }}
        >
          {/* The hidden copy sets the height, so the field grows with the text. */}
          <span
            aria-hidden
            className="invisible col-start-1 row-start-1 wrap-anywhere whitespace-pre-wrap"
          >
            {words || PLACEHOLDER}{" "}
          </span>
          <textarea
            ref={field}
            value={words}
            rows={1}
            cols={1}
            maxLength={MAX_WEIGHT}
            dir="auto"
            placeholder={PLACEHOLDER}
            aria-label={PLACEHOLDER}
            aria-describedby="your-line"
            enterKeyHint="go"
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={onKeyDown}
            className="col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent wrap-anywhere outline-none"
          />
        </div>
        <div className="mt-1 flex min-h-9 items-center gap-4 text-14/[1.125rem] text-ink-3 max-tablet:mt-1.5 max-tablet:min-h-11">
          <p id="your-line" className="text-pretty">
            {hasWords
              ? "Nobody can see it until then, and you can’t change it."
              : "You can pick another day, from a week to 18 months away."}
          </p>
          <m.span
            initial={false}
            animate={{ opacity: hasWords ? 1 : 0 }}
            transition={quick}
            // On a phone nothing blinks in the line yet, so the button shows that this is a place to write.
            className={cn("ml-auto", !hasWords && "invisible touch:visible touch:opacity-100!")}
          >
            <Button type="submit" variant="solid" className="max-tablet:h-11">
              Post
            </Button>
          </m.span>
        </div>
      </div>
      <span className={cn(dateText, "text-right hover-fade", hasWords ? "text-ink" : "text-ink-3")}>
        <PassingDays days={days} delay={FIRST_MS} />
      </span>
    </form>
  );
}
