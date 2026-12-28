import { createContext, type ReactNode, use, useRef, useState } from "react";

import { focusAtEnd } from "#/lib/focus-at-end.ts";
import { useLayer } from "#/lib/layers.ts";
import { useMe } from "#/lib/me.ts";
import type { PlainPost } from "#/shared/contract.ts";

import { readDraft, restoreDrafts, startDraft } from "./draft.ts";

/** What a new post starts with. */
interface Start {
  quote?: PlainPost;
  text?: string;
}

interface Compose {
  isOpen: boolean;
  /** Goes to the composer in the feed when it is on screen, and opens the dialog when it isn't. */
  open: (start?: Start) => void;
  setOpen: (open: boolean) => void;
  /** What the keyboard was on before one of them took it. Asking forgets it. */
  takePrevious: () => HTMLElement | null;
  /** The post that is being answered in a dialog. */
  answering: PlainPost | null;
  setAnswering: (post: PlainPost | null) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
}

const ComposeContext = createContext<Compose | null>(null);

function focusInlineComposer() {
  const composer = document.querySelector<HTMLElement>("[data-composer=inline]");
  const field = [...(composer?.querySelectorAll("textarea") ?? [])].at(-1);
  if (!composer || !field) return false;
  const { top, bottom } = composer.getBoundingClientRect();
  if (top < 52 || bottom > innerHeight) return false;
  focusAtEnd(field);
  return true;
}

/** What can be opened from anywhere: a new post, an answer, and the list of shortcuts. */
export function ComposeProvider({ children }: { children: ReactNode }) {
  const { person } = useMe();
  const [isOpen, setOpen] = useState(false);
  const [answering, setAnswering] = useState<PlainPost | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const previous = useRef<HTMLElement>(null);
  const remember = () => {
    const { activeElement } = document;
    previous.current = activeElement instanceof HTMLElement ? activeElement : null;
  };
  useLayer(shortcutsOpen, () => setShortcutsOpen(false));

  // Without waiting for anything if it can, or an iPhone doesn't bring up its keyboard.
  const show = () => {
    if (readDraft().quote || !focusInlineComposer()) setOpen(true);
  };
  const begin = async (start: Start) => {
    if (!person) return;
    await restoreDrafts(person.id);
    startDraft(start);
    show();
  };
  return (
    <ComposeContext
      value={{
        isOpen,
        open: (start = {}) => {
          remember();
          if (start.quote || start.text) void begin(start);
          else show();
        },
        setOpen,
        takePrevious: () => {
          const element = previous.current;
          previous.current = null;
          return element?.isConnected && element !== document.body ? element : null;
        },
        answering,
        setAnswering: (post) => {
          if (post) remember();
          setAnswering(post);
        },
        shortcutsOpen,
        setShortcutsOpen,
      }}
    >
      {children}
    </ComposeContext>
  );
}

export function useCompose() {
  const compose = use(ComposeContext);
  if (!compose) throw new Error("useCompose needs a ComposeProvider above it");
  return compose;
}
