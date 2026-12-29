import { useEffect, useState } from "react";

/** Shorter than most people wait between two letters while they think, longer than while they type. */
const PAUSE_MS = 250;

/**
 * What was typed, once there is a pause of `ms`. Saves asking the server about every letter. Until the
 * first pause it is `start`. What is empty needs no pause.
 */
export function usePaused(text: string, ms = PAUSE_MS, start = text) {
  const [paused, setPaused] = useState(start);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(text), ms);
    return () => clearTimeout(timer);
  }, [text, ms]);
  return text && paused;
}
