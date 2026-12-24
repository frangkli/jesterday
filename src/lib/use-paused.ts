import { useEffect, useState } from "react";

/** What was typed, once there is a pause of `ms`. Saves asking the server about every letter. */
export function usePaused(text: string, ms: number) {
  const [paused, setPaused] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(text), ms);
    return () => clearTimeout(timer);
  }, [text, ms]);
  return paused;
}
