import { createContext, type ReactNode, use, useRef, useState } from "react";

import type { PlainPost } from "#/shared/contract.ts";

import { useLayer } from "./layers.ts";

/** What a new post starts with. */
interface Start {
  quote?: PlainPost;
  text?: string;
}

interface Compose {
  isOpen: boolean;
  start: Start;
  /** Goes to the composer in the feed when it is on screen, and opens the dialog when it isn't. */
  open: (start?: Start) => void;
  /** What the keyboard was on before the composer took it. Asking forgets it. */
  takePrevious: () => HTMLElement | null;
  setOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
}

const ComposeContext = createContext<Compose | null>(null);

function focusInlineComposer() {
  const composer = document.querySelector<HTMLElement>("[data-composer=inline]");
  const field = composer?.querySelector("textarea");
  if (!composer || !field) return false;
  const { top, bottom } = composer.getBoundingClientRect();
  if (top < 52 || bottom > innerHeight) return false;
  field.focus({ preventScroll: true });
  return true;
}

/** The two dialogs that can open from anywhere: a new post, and the list of shortcuts. */
export function ComposeProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const [start, setStart] = useState<Start>({});
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const previous = useRef<HTMLElement>(null);
  useLayer(isOpen, () => setOpen(false));
  useLayer(shortcutsOpen, () => setShortcutsOpen(false));
  return (
    <ComposeContext
      value={{
        isOpen,
        start,
        open: (wanted = {}) => {
          const { activeElement } = document;
          previous.current = activeElement instanceof HTMLElement ? activeElement : null;
          setStart(wanted);
          if (wanted.quote || !focusInlineComposer()) setOpen(true);
        },
        takePrevious: () => {
          const element = previous.current;
          previous.current = null;
          return element?.isConnected && element !== document.body ? element : null;
        },
        setOpen,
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
