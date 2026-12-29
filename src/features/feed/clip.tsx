import {
  type ComponentProps,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "#/lib/cn.ts";
import { formatSeconds } from "#/lib/dates.ts";
import type { Media } from "#/shared/contract.ts";
import { ExpandIcon, MutedIcon, PauseIcon, PlayIcon, ShrinkIcon, SoundIcon } from "#/ui/icons.tsx";

import { AltButton, badgeClass, fillClass } from "./alt.tsx";
import { mayStart, togglePlaying, toggleSound, useAutoplay } from "./autoplay.ts";

declare global {
  interface HTMLVideoElement {
    /** The only way to fill the screen on an iPhone. */
    webkitEnterFullscreen?: () => void;
  }
}

/** Lets the still wait like any other photo. The types don't know yet that a video can do this. */
const isLazy = { loading: "lazy" };

/** Runs by itself while it is on screen. */
export const Gif = ({ gif }: { gif: Media }) =>
  gif.url.endsWith(".gif") ? <GifFile gif={gif} /> : <GifVideo gif={gif} />;

/** From a GIF search these are silent videos, which are a tenth of the size. */
function GifVideo({ gif }: { gif: Media }) {
  const video = useRef<HTMLVideoElement>(null);
  const [isPlaying, setPlaying] = useState(false);
  useAutoplay(video, true);
  return (
    <GifFrame
      alt={gif.alt}
      isPlaying={isPlaying}
      onToggle={() => video.current && togglePlaying(video.current)}
    >
      <video
        {...isLazy}
        ref={video}
        src={gif.url}
        poster={gif.poster ?? undefined}
        aria-label={gif.alt || undefined}
        muted
        loop
        playsInline
        preload={gif.poster ? "none" : "metadata"}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className={fillClass}
      />
    </GifFrame>
  );
}

/** No browser can pause a real GIF, so a still of its first picture takes its place. */
function GifFile({ gif }: { gif: Media }) {
  const image = useRef<HTMLImageElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setPlaying] = useState(true);

  useEffect(() => {
    const drawn = async () => {
      // Fails for a file that didn't load, and then there is nothing to pause.
      await image.current?.decode();
      if (image.current)
        still.current?.getContext("2d")?.drawImage(image.current, 0, 0, gif.width, gif.height);
      setPlaying(mayStart());
    };
    drawn().catch(() => {});
  }, [gif]);

  return (
    <GifFrame alt={gif.alt} isPlaying={isPlaying} onToggle={() => setPlaying(!isPlaying)}>
      <img
        ref={image}
        src={gif.url}
        alt={gif.alt}
        loading="lazy"
        draggable={false}
        className={fillClass}
      />
      <canvas
        ref={still}
        aria-hidden
        width={gif.width}
        height={gif.height}
        className={cn(fillClass, "absolute inset-0", isPlaying && "invisible")}
      />
    </GifFrame>
  );
}

interface GifFrameProps {
  alt: string;
  isPlaying: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function GifFrame({ alt, isPlaying, onToggle, children }: GifFrameProps) {
  const Icon = isPlaying ? PauseIcon : PlayIcon;
  return (
    <span className="photo-edge absolute inset-0 rounded-[inherit]">
      {children}
      <span className="absolute bottom-2 left-2 z-1 flex gap-1">
        <AltButton>{alt}</AltButton>
        <button
          type="button"
          aria-label={isPlaying ? "Pause GIF" : "Play GIF"}
          onClick={onToggle}
          className={cn(badgeClass, "press hit flex items-center gap-0.5 pl-1 hover:bg-black/75")}
        >
          <Icon className="size-3" />
          GIF
        </button>
      </span>
    </span>
  );
}

/** Short ones start over, like people expect from a clip of a few seconds. */
const LOOPS_UNDER = 60;
/** The tools go away this long after the last sign of someone. */
const REST_MS = 2_500;

/** Plays without sound once it is on screen. The tools come when someone reaches for them. */
export function Video({ clip }: { clip: Media }) {
  const box = useRef<HTMLSpanElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [isPlaying, setPlaying] = useState(false);
  const [isMuted, setMuted] = useState(true);
  const [isFull, setFull] = useState(false);
  // Not started yet, or played to its end.
  const [isAtRest, setAtRest] = useState(true);
  const [time, setTime] = useState(0);
  const { isAwake, wake, rest } = useAwake();
  useAutoplay(video, false);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const seconds = clip.seconds ?? 0;
  const showsTools = !isAtRest && (isAwake || !isPlaying);

  const toggle = () => video.current && togglePlaying(video.current);
  const press = ({ pointerType }: PointerEvent) => {
    // A finger brings the tools first. A mouse already has them by coming here.
    if (pointerType !== "touch") toggle();
    else if (isAwake) rest();
    else wake();
  };
  const expand = () => {
    if (isFull) void document.exitFullscreen();
    else if (box.current?.requestFullscreen) void box.current.requestFullscreen();
    else video.current?.webkitEnterFullscreen?.();
  };

  return (
    <span
      ref={box}
      onPointerMove={({ pointerType }) => pointerType !== "touch" && wake()}
      onPointerLeave={({ pointerType }) => pointerType !== "touch" && rest()}
      onFocus={wake}
      className="photo-edge @container absolute inset-0 rounded-[inherit] text-white"
    >
      {/* Captions would have to come from whoever posted it, and there is no way to add them. */}
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        {...isLazy}
        ref={video}
        src={clip.url}
        poster={clip.poster ?? undefined}
        aria-label={clip.alt || undefined}
        muted
        loop={seconds < LOOPS_UNDER}
        playsInline
        preload={clip.poster ? "none" : "metadata"}
        onPointerUp={press}
        onPlay={() => {
          setPlaying(true);
          setAtRest(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setAtRest(true)}
        onVolumeChange={({ currentTarget }) => setMuted(currentTarget.muted)}
        onTimeUpdate={({ currentTarget }) => setTime(Math.floor(currentTarget.currentTime))}
        className={cn(
          fillClass,
          "touch-pan-y",
          isFull && "bg-black object-contain! dark:brightness-100",
        )}
      />
      <button
        type="button"
        aria-label={clip.alt ? `Play video: ${clip.alt}` : "Play video"}
        inert={!isAtRest}
        onClick={toggle}
        className={cn(
          "group/play absolute inset-0 flex items-center justify-center rounded-[inherit] transition-opacity duration-140",
          !isAtRest && "opacity-0",
        )}
      >
        <span className="flex size-13 items-center justify-center rounded-full bg-black/55 backdrop-blur-md hover-fade group-hover/play:bg-black/70 group-hover/play:duration-0">
          <PlayIcon className="size-6" />
        </span>
      </button>

      <span
        className={cn(
          "absolute bottom-2 left-2 z-1 flex gap-1 transition-[translate] duration-200 ease-out",
          showsTools && "-translate-y-9",
        )}
      >
        <AltButton>{clip.alt}</AltButton>
        <span
          className={cn(
            badgeClass,
            "pointer-events-none transition-opacity duration-140",
            showsTools && "opacity-0",
          )}
        >
          {formatSeconds(seconds - (isPlaying ? time : 0))}
        </span>
      </span>

      <span
        inert={!showsTools}
        className={cn(
          "absolute inset-x-0 bottom-0 flex h-16 items-end rounded-b-[inherit] bg-linear-to-t from-black/65 to-transparent pr-10 pb-1 pl-1 transition-opacity duration-140 max-tablet:pr-12",
          !showsTools && "opacity-0",
        )}
      >
        <Tool label={isPlaying ? "Pause" : "Play"} onClick={toggle}>
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </Tool>
        <span className="flex h-9 min-w-0 grow items-center gap-3 px-1.5 text-13 tabular-nums touch:h-11">
          <Progress
            video={video}
            seconds={seconds}
            isMoving={isPlaying && showsTools}
            onSeek={(at) => {
              if (video.current) video.current.currentTime = at;
            }}
          />
          <span className="shrink-0">
            {formatSeconds(time)}
            <span className="@max-[300px]:hidden"> / {formatSeconds(seconds)}</span>
          </span>
        </span>
        <Tool label={isFull ? "Leave full screen" : "Full screen"} onClick={expand}>
          {isFull ? <ShrinkIcon /> : <ExpandIcon />}
        </Tool>
      </span>
      {/* On its own, because it is there before the others: sound is what people look for first. */}
      {!isAtRest && (
        <Tool
          label={isMuted ? "Turn sound on" : "Turn sound off"}
          onClick={() => video.current && toggleSound(video.current)}
          className="absolute right-1 bottom-1 *:relative before:absolute before:inset-1.5 before:rounded-full before:bg-black/45"
        >
          {isMuted ? <MutedIcon className="size-4.5" /> : <SoundIcon className="size-4.5" />}
        </Tool>
      )}
    </span>
  );
}

/** Whether someone is there, going by the mouse, a finger or the keyboard. */
function useAwake() {
  const [isAwake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rest = () => {
    clearTimeout(timer.current);
    setAwake(false);
  };
  const wake = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), REST_MS);
    setAwake(true);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { isAwake, wake, rest };
}

const Tool = ({ label, className, ...props }: ComponentProps<"button"> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    className={cn(
      "press flex size-9 shrink-0 items-center justify-center rounded-lg focus-visible:-outline-offset-4 focus-visible:outline-white touch:size-11",
      className,
    )}
    {...props}
  />
);

interface ProgressProps {
  video: { readonly current: HTMLVideoElement | null };
  seconds: number;
  isMoving: boolean;
  onSeek: (at: number) => void;
}

/** Follows the video frame by frame, without drawing anything else again. */
function Progress({ video, seconds, isMoving, onSeek }: ProgressProps) {
  const range = useRef<HTMLInputElement>(null);
  const show = (at: number) => {
    if (!range.current) return;
    range.current.value = String(at);
    range.current.style.setProperty("--done", `${(at / seconds) * 100}%`);
  };

  useEffect(() => {
    if (!isMoving) return;
    let frame = 0;
    const follow = () => {
      show(video.current?.currentTime ?? 0);
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  });

  return (
    <input
      ref={range}
      type="range"
      aria-label="Where it is"
      min={0}
      max={seconds}
      step="any"
      defaultValue={0}
      onChange={({ currentTarget }) => {
        const at = Number(currentTarget.value);
        onSeek(at);
        show(at);
      }}
      className="progress min-w-0 grow"
    />
  );
}
