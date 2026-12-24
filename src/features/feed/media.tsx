import { useEffect, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import type { Media, PlainPost } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { PlayIcon, SmallCloseIcon } from "#/ui/icons.tsx";

import { useLightbox } from "./lightbox.tsx";

/** More than this many are counted on the last one. */
const SHOWN = 4;

interface MediaGridProps {
  media: Media[];
  /** The post they belong to, which is named under a photo when it is open. */
  post?: PlainPost;
  className?: string;
  /** Hides them until someone asks, because the writer said they may be upsetting. */
  isCovered?: boolean;
  /** Marks them while writing. Without it they open full size. */
  onRemove?: (id: string) => void;
}

const layouts: Record<number, string> = {
  1: "",
  2: "grid-cols-2 aspect-[2/1]",
  3: "grid-cols-[1.62fr_1fr] grid-rows-2 aspect-[16/9]",
  4: "grid-cols-2 grid-rows-2 aspect-[3/2]",
};

/** One outer corner radius around the whole set, tighter corners where photos meet. */
export function MediaGrid({ media, post, className, isCovered, onRemove }: MediaGridProps) {
  const [covered, setCovered] = useState(isCovered ?? false);
  const shown = onRemove ? media : media.slice(0, SHOWN);
  const only = shown.length === 1 ? shown[0] : undefined;
  const writing = onRemove !== undefined;
  const hidden = media.length - shown.length;
  return (
    <div className={cn("relative", className)}>
      <div
        inert={covered}
        className={cn(
          "grid gap-[3px] select-none",
          layouts[Math.min(shown.length, SHOWN)],
          writing && !only && "aspect-[2/1]!",
          covered && "invisible",
        )}
      >
        {shown.map((item, index) => (
          <div
            key={item.id}
            className={cn(
              "relative min-h-0 min-w-0",
              corners(shown.length, index),
              shown.length === 3 && index === 0 && "row-span-2",
            )}
            style={{
              backgroundColor: item.color ?? undefined,
              ...(only && (writing ? whileWriting(only) : { aspectRatio: feedRatio(only) })),
            }}
          >
            {item.kind === "image" ? (
              <Photo photo={item} post={writing ? undefined : post} />
            ) : (
              <Clip clip={item} />
            )}
            {hidden > 0 && index === SHOWN - 1 && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[inherit] bg-black/50 text-22 font-medium text-white tabular-nums">
                +{hidden}
              </span>
            )}
            {onRemove && (
              <button
                type="button"
                aria-label={`Remove ${item.alt || "this photo"}`}
                onClick={() => onRemove(item.id)}
                className="press hit absolute! top-2 right-2 flex size-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-black/75"
              >
                <SmallCloseIcon />
              </button>
            )}
          </div>
        ))}
      </div>
      {covered && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-track px-4 text-center">
          <p className="text-14 text-pretty text-ink-2">
            The author says this may be upsetting to see.
          </p>
          <Button size={32} onClick={() => setCovered(false)}>
            Show
          </Button>
        </div>
      )}
    </div>
  );
}

const fillClass = "size-full rounded-[inherit] object-cover dark:brightness-92";

function Photo({ photo, post }: { photo: Media; post: PlainPost | undefined }) {
  const lightbox = useLightbox();
  return (
    <button
      type="button"
      disabled={!post}
      aria-label={photo.alt ? `Open photo: ${photo.alt}` : "Open photo"}
      onPointerEnter={lightbox.prepare}
      onFocus={lightbox.prepare}
      onClick={(event) =>
        post &&
        lightbox.open({
          post,
          photo: photo.id,
          thumbnail: event.currentTarget,
          // A click without a count came from the keyboard.
          byKeyboard: event.detail === 0,
        })
      }
      data-photo={photo.id}
      // Invisible but still there, so a click can call the photo back on its way home.
      style={{ opacity: lightbox.away === photo.id ? 0 : undefined }}
      className="photo-edge absolute inset-0 cursor-zoom-in rounded-[inherit] focus-visible:outline-offset-3 disabled:cursor-default"
    >
      <img
        src={photo.small}
        alt={photo.alt}
        draggable={false}
        loading="lazy"
        className={fillClass}
      />
    </button>
  );
}

/** "0:07" */
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** A GIF runs by itself while it is on screen. A video waits to be asked. */
function Clip({ clip }: { clip: Media }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const isGif = clip.kind === "gif";

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) element.pause();
      // Browsers may refuse, to save power. Then the still picture stays.
      else if (isGif && !isStill) element.play().catch(() => {});
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isGif]);

  return (
    <span className="photo-edge absolute inset-0 rounded-[inherit]">
      {/* Captions would have to come from whoever posted it, and there is no way to add them. */}
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={video}
        src={clip.url}
        poster={clip.poster ?? undefined}
        aria-label={clip.alt || undefined}
        muted={isGif}
        loop={isGif}
        playsInline
        controls={started}
        preload={clip.poster ? "none" : "metadata"}
        className={cn(fillClass, started && "bg-black object-contain!")}
      />
      {isGif ? (
        <Badge>GIF</Badge>
      ) : (
        !started && (
          <button
            type="button"
            aria-label={clip.alt ? `Play video: ${clip.alt}` : "Play video"}
            onClick={() => {
              setStarted(true);
              void video.current?.play();
            }}
            className="group/play absolute inset-0 flex items-center justify-center rounded-[inherit]"
          >
            <span className="flex size-13 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors duration-140 group-hover/play:bg-black/70">
              <PlayIcon className="size-6" />
            </span>
            {clip.seconds !== null && <Badge>{clock(clip.seconds)}</Badge>}
          </button>
        )
      )}
    </span>
  );
}

const Badge = ({ children }: { children: string }) => (
  <span className="pointer-events-none absolute bottom-2 left-2 rounded-[5px] bg-black/60 px-1.5 text-11 leading-5 font-medium text-white tabular-nums">
    {children}
  </span>
);

/** Wide photos are cropped a little so one post doesn't fill the screen. They open whole. */
function feedRatio({ width, height }: Media) {
  const ratio = width / height;
  return ratio > 1 ? Math.min(Math.max(ratio, 1.65), 2) : Math.max(ratio, 0.8);
}

/** Whole, but never so tall that the button to post it leaves the screen. */
function whileWriting({ width, height }: Media) {
  const ratio = width / height;
  return { aspectRatio: ratio, width: `min(100%, ${Math.round(266 * ratio)}px)` };
}

function corners(count: number, index: number) {
  if (count === 1) return "rounded-xl";
  if (count === 2)
    return index === 0 ? "rounded-l-xl rounded-r-[3px]" : "rounded-r-xl rounded-l-[3px]";
  if (count === 3) {
    return [
      "rounded-l-xl rounded-r-[3px]",
      "rounded-[3px] rounded-tr-xl",
      "rounded-[3px] rounded-br-xl",
    ][index];
  }
  return [
    "rounded-[3px] rounded-tl-xl",
    "rounded-[3px] rounded-tr-xl",
    "rounded-[3px] rounded-bl-xl",
    "rounded-[3px] rounded-br-xl",
  ][index];
}
