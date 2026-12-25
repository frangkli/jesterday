import { useEffect, useState } from "react";

/**
 * What was typed, once there is a pause of `ms`. Saves asking the server about every letter. Until the
 * first pause it is `start`.
 */
export function usePaused(text: string, ms: number, start = text) {
  const [paused, setPaused] = useState(start);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(text), ms);
    return () => clearTimeout(timer);
  }, [text, ms]);
  return paused;
}
