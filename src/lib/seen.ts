import { type RefObject, useEffect } from "react";

import { api } from "./api.ts";
import { useMe } from "./me.ts";

/** A post counts as seen once half of it, or half a screen of a long one, has been on screen. */
const SHARE = 0.5;
const SEND_MS = 5_000;
/** What the API takes at once. */
const MOST = 100;

const seen = new Set<string>();
const waiting = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

function sendSeen() {
  timer = undefined;
  const ids = [...waiting].slice(0, MOST);
  for (const id of ids) waiting.delete(id);
  // A number that is a little low is no reason to bother anyone.
  api.posts.seen({ ids }).catch(() => {});
  if (waiting.size > 0) timer = setTimeout(sendSeen, SEND_MS);
}

let observer: IntersectionObserver | undefined;

function watchPost(element: HTMLElement) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { target, intersectionRatio, intersectionRect } of entries) {
        const id = target instanceof HTMLElement && target.dataset.post;
        const isSeen = intersectionRatio >= SHARE || intersectionRect.height >= innerHeight * SHARE;
        if (!id || !isSeen || seen.has(id)) continue;
        seen.add(id);
        waiting.add(id);
        timer ??= setTimeout(sendSeen, SEND_MS);
      }
    },
    { threshold: [0, SHARE / 2, SHARE] },
  );
  observer.observe(element);
  return () => observer?.unobserve(element);
}

/** Counts a view of the post an element shows, once per visit. */
export function useSeen(element: RefObject<HTMLElement | null>, postId: string | undefined) {
  const { person } = useMe();
  const counts = person !== null && postId !== undefined;
  useEffect(() => {
    if (counts && element.current) return watchPost(element.current);
  }, [counts, element]);
}
