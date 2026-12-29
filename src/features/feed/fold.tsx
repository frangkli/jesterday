import { createContext, use, useEffect, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { createOutside } from "#/lib/outside.ts";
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
  /** What else someone may want to do now. */
  more?: { label: string; onClick: () => void }[];
  /** While the server doesn't have it yet, there is only room for the words. */
  isWaiting?: boolean;
}

const folds = new Map<string, Fold>();
const foldsShown = createOutside();

function setFold(postId: string, fold?: Fold) {
  if (fold) folds.set(postId, fold);
  else folds.delete(postId);
  foldsShown.changed();
}

/**
 * For the post that someone puts away with `change`. The others that go along with it say nothing.
 * The line opens at once, so the page moves only once, and its words come when that is certain.
 */
export function foldPost(postId: string, fold: Fold, change: (onDone: () => void) => void) {
  if (!folds.has(postId)) setFold(postId, { ...fold, isWaiting: true });
  change(() => setFold(postId, fold));
}

export const useFold = (postId: string) => foldsShown.useValue(() => folds.get(postId), undefined);

const LINE_MS = 7_000;
const MENU_LEAVES_MS = 200;

/** The post is back, so the keyboard can go on from it. */
const focusPost = (postId: string) =>
  document
    .querySelector<HTMLElement>(`[data-row][data-post="${postId}"]`)
    ?.focus({ preventScroll: true });

/** Stands where a post was, long enough to change your mind. */
export function FoldLine({ postId, fold }: { postId: string; fold: Fold }) {
  const undo = useRef<HTMLButtonElement>(null);
  const isUndone = useRef(false);
  const isWaiting = fold.isWaiting ?? false;
  // It doesn't close under someone's hand.
  const [isHeld, setHeld] = useState(false);

  useEffect(() => {
    if (isHeld) return;
    const timer = setTimeout(() => setFold(postId), LINE_MS);
    return () => clearTimeout(timer);
  }, [postId, isHeld]);

  // The menu wants to give the keyboard back to its button, which is gone by the time it closed.
  useEffect(() => {
    const goOn = (focus: () => void) =>
      setTimeout(() => {
        if (document.activeElement === document.body) focus();
      }, MENU_LEAVES_MS);
    // It leaves without having said anything when the server didn't get it.
    if (isWaiting) return () => void goOn(() => focusPost(postId));
    const timer = goOn(() => undo.current?.focus({ preventScroll: true }));
    return () => clearTimeout(timer);
  }, [postId, isWaiting]);

  useEffect(
    () => () => {
      if (!isUndone.current) return;
      setFold(postId);
      focusPost(postId);
    },
    [postId],
  );

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={({ target }) => setHeld(target.matches(":focus-visible"))}
      onBlur={() => setHeld(false)}
      inert={isWaiting}
      className={cn(
        "relative flex flex-wrap items-center justify-end gap-x-1 py-2 pl-13 transition-opacity after:absolute after:right-0 after:bottom-0 after:left-13 after:h-px after:bg-line max-tablet:pr-2 max-tablet:pl-17 max-tablet:after:right-4 max-tablet:after:left-17",
        isWaiting && "opacity-0",
      )}
    >
      <p
        role="status"
        className={cn(
          "mr-2 min-w-0 flex-1 text-14 text-pretty wrap-anywhere text-ink-3",
          // On a phone there is no room for it beside several buttons.
          fold.more && "max-tablet:basis-full",
        )}
      >
        {fold.words}
      </p>
      {fold.more?.map(({ label, onClick }) => (
        <Button key={label} size={32} variant="quiet" onClick={onClick}>
          {label}
        </Button>
      ))}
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
