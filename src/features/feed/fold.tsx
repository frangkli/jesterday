import { createContext, use, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "#/ui/button.tsx";

/**
 * True in lists that leave out what someone hides and whom they mute. A post that is put away there
 * leaves one line in its place. Elsewhere it stays, and a toast says what happened.
 */
export const Selective = createContext(false);
export const useIsSelective = () => use(Selective);

/** What to say in the place of a post, for a moment. */
export interface Fold {
  words: string;
  undo: () => void;
}

const folds = new Map<string, Fold>();
const listeners = new Set<() => void>();

function setFold(postId: string, fold: Fold | undefined) {
  if (fold) folds.set(postId, fold);
  else folds.delete(postId);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** For the post that someone put away. The others that go along with it say nothing. */
export const foldPost = (postId: string, fold: Fold) => setFold(postId, fold);

export const useFold = (postId: string) =>
  useSyncExternalStore(
    subscribe,
    () => folds.get(postId),
    () => undefined,
  );

const LINE_MS = 7_000;
const MENU_LEAVES_MS = 200;

/** Stands where a post was, long enough to change your mind. */
export function FoldLine({ postId, fold }: { postId: string; fold: Fold }) {
  const undo = useRef<HTMLButtonElement>(null);
  const isUndone = useRef(false);
  // It doesn't close under someone's hand.
  const [isHeld, setHeld] = useState(false);

  useEffect(() => {
    if (isHeld) return;
    const timer = setTimeout(() => setFold(postId, undefined), LINE_MS);
    return () => clearTimeout(timer);
  }, [postId, isHeld]);

  useEffect(() => {
    // The menu wants to give the keyboard back to its button, which is gone by the time it closed.
    const timer = setTimeout(() => {
      if (document.activeElement === document.body) undo.current?.focus({ preventScroll: true });
    }, MENU_LEAVES_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(
    () => () => {
      // The post is back, so the keyboard can go on from it.
      if (isUndone.current)
        document
          .querySelector<HTMLElement>(`[data-row][data-post="${postId}"]`)
          ?.focus({ preventScroll: true });
    },
    [postId],
  );

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={({ target }) => setHeld(target.matches(":focus-visible"))}
      onBlur={() => setHeld(false)}
      className="relative flex items-center justify-between gap-3 py-2 pl-13 after:absolute after:right-0 after:bottom-0 after:left-13 after:h-px after:bg-line max-tablet:pr-2 max-tablet:pl-17 max-tablet:after:right-4 max-tablet:after:left-17"
    >
      <p role="status" className="min-w-0 text-14 text-pretty wrap-anywhere text-ink-3">
        {fold.words}
      </p>
      <Button
        ref={undo}
        size={32}
        variant="quiet"
        onClick={() => {
          isUndone.current = true;
          fold.undo();
        }}
      >
        Undo
      </Button>
    </div>
  );
}
