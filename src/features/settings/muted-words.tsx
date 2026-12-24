import { type FormEvent, useRef, useState } from "react";

import { Pages } from "#/features/feed/feed.tsx";
import { useMutedWords } from "#/lib/people.ts";
import { LIMITS } from "#/shared/limits.ts";
import { isBlank } from "#/shared/text.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Button } from "#/ui/button.tsx";
import { Gliding } from "#/ui/gliding.tsx";
import { SmallCloseIcon } from "#/ui/icons.tsx";

export const MutedWords = () => (
  <>
    <TitleHeader title="Muted words" back />
    <div className="max-tablet:px-4">
      <p className="pt-4 text-14 text-pretty text-ink-2">
        Posts with one of these words stay out of your feeds and notifications. You still find them
        when you search.
      </p>
      <Pages
        name="words"
        failed="Your words didn’t load"
        skeleton={<span className="skeleton mt-4 block h-9 rounded-lg" />}
      >
        <Words />
      </Pages>
    </div>
  </>
);

function Words() {
  const { words, set } = useMutedWords();
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLUListElement>(null);
  const add = (event: FormEvent) => {
    event.preventDefault();
    // As the server keeps it, so it is the same word when the answer comes.
    const word = typed.trim().replaceAll(/\s+/g, " ").toLowerCase();
    if (isBlank(word)) return;
    set(word, true);
    setTyped("");
  };
  return (
    <>
      <form onSubmit={add} className="mt-4 flex gap-2">
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="A word or a phrase"
          aria-label="A word to mute"
          maxLength={LIMITS.mutedWord}
          autoComplete="off"
          enterKeyHint="done"
          className="field h-9 min-w-0 grow px-3 text-14 text-ink max-tablet:h-11 max-tablet:text-16"
        />
        <Button type="submit" disabled={isBlank(typed)} className="max-tablet:h-11">
          Mute
        </Button>
      </form>
      <Gliding box={box}>
        <ul ref={box} className="mt-3">
          {words.map((word) => (
            <li
              key={word}
              data-key={word}
              className="flex min-h-11 items-center justify-between gap-4 border-b border-line text-15"
            >
              <span dir="auto" className="min-w-0 wrap-anywhere">
                {word}
              </span>
              <button
                type="button"
                aria-label={`Unmute ${word}`}
                onClick={() => set(word, false)}
                className="press hit -mr-2 flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-fill hover:text-ink"
              >
                <SmallCloseIcon />
              </button>
            </li>
          ))}
        </ul>
      </Gliding>
    </>
  );
}
