import { type RefObject, useEffect } from "react";

declare global {
  interface Navigator {
    /** Not in every browser. */
    connection?: { saveData?: boolean };
  }
}

/** This much of a clip has to be on screen. */
const SHARE = 0.5;

interface Clip {
  isGif: boolean;
  isOnScreen: boolean;
  /** The reader paused it, which holds until it leaves the screen. */
  isHeld: boolean;
}

const clips = new Map<HTMLVideoElement, Clip>();
/**
 * GIFs run while they are on screen. Of the videos only one does, and it stays the one until it
 * leaves, so two that share the screen don't take turns.
 */
let chosen: HTMLVideoElement | undefined;
/** Whoever turns the sound on wants to hear the next one too. */
let isMuted = true;

/** Not for someone who asked for less movement, or for less data. */
export const mayStart = () =>
  !matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-data: reduce)").matches &&
  !navigator.connection?.saveData;

async function start(video: HTMLVideoElement, muted: boolean) {
  video.muted = muted;
  try {
    await video.play();
  } catch {
    // Not with sound before anyone has touched the page. Or not at all, to save power, and then
    // the still picture stays.
    if (!muted && video.paused) await start(video, true);
  }
}

const fromMiddle = (video: HTMLVideoElement) => {
  const { top, bottom } = video.getBoundingClientRect();
  return Math.abs((top + bottom) / 2 - innerHeight / 2);
};

function chooseNext() {
  if (chosen || !mayStart()) return;
  [chosen] = [...clips]
    .flatMap(([video, { isGif, isOnScreen, isHeld }]) =>
      isOnScreen && !isGif && !isHeld ? [video] : [],
    )
    .toSorted((a, b) => fromMiddle(a) - fromMiddle(b));
  if (chosen) void start(chosen, isMuted);
}

function comeOrGo(video: HTMLVideoElement, clip: Clip, isOnScreen: boolean) {
  if (clip.isOnScreen === isOnScreen) return;
  clip.isOnScreen = isOnScreen;
  if (isOnScreen) {
    if (clip.isGif && mayStart()) void start(video, true);
    return;
  }
  clip.isHeld = false;
  video.pause();
  if (chosen === video) chosen = undefined;
}

let observer: IntersectionObserver | undefined;

export function useAutoplay(element: RefObject<HTMLVideoElement | null>, isGif: boolean) {
  useEffect(() => {
    const video = element.current;
    if (!video) return;
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const { target, intersectionRatio } of entries)
          for (const [other, clip] of clips)
            if (other === target) comeOrGo(other, clip, intersectionRatio >= SHARE);
        chooseNext();
      },
      { threshold: SHARE },
    );
    const clip = { isGif, isOnScreen: false, isHeld: false };
    clips.set(video, clip);
    observer.observe(video);
    return () => {
      observer?.unobserve(video);
      comeOrGo(video, clip, false);
      clips.delete(video);
      chooseNext();
    };
  }, [element, isGif]);
}

/** Someone pressed play or pause. */
export function togglePlaying(video: HTMLVideoElement) {
  const clip = clips.get(video);
  if (!clip) return;
  clip.isHeld = !video.paused;
  if (clip.isHeld) {
    video.pause();
    return;
  }
  if (!clip.isGif) {
    if (chosen !== video) chosen?.pause();
    chosen = video;
  }
  void start(video, clip.isGif || isMuted);
}

export function toggleSound(video: HTMLVideoElement) {
  isMuted = !video.muted;
  video.muted = isMuted;
}
