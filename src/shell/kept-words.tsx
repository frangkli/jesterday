import { useLocation } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { dropKeptWords, useKeptWords } from "#/features/home/kept-words.ts";
import { useMe } from "#/lib/me.ts";
import { useCompose } from "#/state/compose.tsx";

/** What someone wrote on the welcome page is waiting in the composer, once they are in. */
export function KeptWords() {
  const { person } = useMe();
  const { pathname } = useLocation();
  const compose = useCompose();
  const words = useKeptWords();
  const isIn = person !== null && pathname !== "/start";

  const bringAlong = useEffectEvent(() => {
    dropKeptWords();
    compose.open({ text: words });
  });
  useEffect(() => {
    if (isIn && words) bringAlong();
  }, [isIn, words]);
  return null;
}
