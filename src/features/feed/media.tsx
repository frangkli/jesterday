import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { scrollBehavior } from "#/lib/motion.ts";
import type { Media, PlainPost } from "#/shared/contract.ts";
import { Button } from "#/ui/button.tsx";
import { ChevronLeftIcon, ChevronRightIcon, SmallCloseIcon } from "#/ui/icons.tsx";

import { AltButton, fillClass } from "./alt.tsx";
import { Gif, Video } from "./clip.tsx";
import { useLightbox } from "./lightbox.tsx";

/** More than this many go in a strip that you swipe. */
const IN_GRID = 4;
/** One photo never fills the screen by itself. */
const TALLEST = 510;

interface MediaGridProps {
  /** Up to twenty photos, or one GIF, or one video. */
  media: Media[];
  /** The post they belong to, which is beside a photo when it is open. */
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

/** What someone asked to see stays open when the post comes by again. */
const uncovered = new Set<string>();

/** The photos of a post, or its GIF or video. */
export function MediaGrid({ media, post, className, isCovered = false, onRemove }: MediaGridProps) {
  const name = media.map(({ id }) => id).join();
  const [covered, setCovered] = useState(isCovered && !uncovered.has(name));
  const isWriting = onRemove !== undefined;
  const contents = (item: Media) => !covered && <Item item={item} post={post} />;
  return (
    <div className={cn("relative", className)}>
      {media.length > IN_GRID && !isWriting ? (
        <Strip photos={media}>{contents}</Strip>
      ) : (
        <Grid media={media} onRemove={onRemove}>
          {contents}
        </Grid>
      )}
      <AnimatePresence initial={false}>
        {covered && (
          <m.div
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 z-1 flex flex-col items-center justify-center gap-3 rounded-xl bg-track px-4 text-center"
          >
            <p className="text-14 text-pretty text-ink-2">
              The author says this may be upsetting to see.
            </p>
            <Button
              size={32}
              onClick={() => {
                uncovered.add(name);
                setCovered(false);
              }}
            >
              Show
            </Button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Item({ item, post }: { item: Media; post: PlainPost | undefined }) {
  switch (item.kind) {
    case "image":
      return <Photo photo={item} post={post} />;
    case "gif":
      return <Gif gif={item} />;
    case "video":
      return <Video clip={item} />;
  }
}

interface GridProps {
  media: Media[];
  onRemove: ((id: string) => void) | undefined;
  children: (item: Media) => ReactNode;
}

/** One outer corner radius around the whole set, tighter corners where photos meet. */
function Grid({ media, onRemove, children }: GridProps) {
  const only = media.length === 1 ? media[0] : undefined;
  const isWriting = onRemove !== undefined;
  return (
    <div
      className={cn(
        "grid gap-[3px] select-none",
        layouts[Math.min(media.length, IN_GRID)],
        isWriting && !only && "aspect-[2/1]!",
      )}
    >
      {media.map((item, index) => (
        <div
          key={item.id}
          className={cn(
            "relative min-h-0 min-w-0",
            corners(media.length, index),
            media.length === 3 && index === 0 && "row-span-2",
          )}
          style={{
            backgroundColor: item.color ?? undefined,
            ...(only && (isWriting ? whileWriting(only) : inFeed(only))),
          }}
        >
          {children(item)}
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
  );
}

/** Whichever way a photo was held, it takes up about as much of the strip as the others. */
const inStrip = ({ width, height }: Media) => Math.min(Math.max(width / height, 0.7), 1.4);

/**
 * Starts where the text starts, and from there photos slide away to both edges of the row, under
 * the author's photo. The row says how far that is.
 */
function Strip({ photos, children }: { photos: Media[]; children: (item: Media) => ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ atStart: true, atEnd: false });
  const move = (by: 1 | -1) => {
    if (!strip.current) return;
    const { left } = strip.current.getBoundingClientRect();
    const textStart = left + Number.parseFloat(getComputedStyle(strip.current).paddingLeft);
    const away = [...strip.current.children].map(
      (cell) => cell.getBoundingClientRect().left - textStart,
    );
    strip.current.scrollBy({
      left: by > 0 ? away.find((far) => far > 1) : away.findLast((far) => far < -1),
      behavior: scrollBehavior(),
    });
  };
  return (
    <div className="group/strip relative select-none">
      <div className="-mr-(--bleed-right,0px) -ml-(--bleed-left,0px)">
        <div
          ref={strip}
          onScroll={({ currentTarget: { scrollLeft, scrollWidth, clientWidth } }) =>
            setEnds({
              atStart: scrollLeft < 1,
              atEnd: scrollLeft > scrollWidth - clientWidth - 1,
            })
          }
          className="flex h-75 snap-x snap-mandatory scroll-pl-(--bleed-left,0px) [scrollbar-width:none] gap-1.5 overflow-x-auto overflow-y-hidden overscroll-x-contain pr-(--bleed-right,0px) pl-(--bleed-left,0px) max-tablet:h-62"
        >
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="relative h-full shrink-0 snap-start rounded-xl"
              style={{ aspectRatio: inStrip(photo), backgroundColor: photo.color ?? undefined }}
            >
              {children(photo)}
            </div>
          ))}
        </div>
      </div>
      <StripButton label="Earlier photos" isHidden={ends.atStart} onClick={() => move(-1)}>
        <ChevronLeftIcon />
      </StripButton>
      <StripButton label="More photos" isHidden={ends.atEnd} onClick={() => move(1)}>
        <ChevronRightIcon />
      </StripButton>
    </div>
  );
}

interface StripButtonProps {
  label: string;
  isHidden: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** For a mouse. Fingers swipe, and the keyboard goes from photo to photo. */
const StripButton = ({ label, isHidden, onClick, children }: StripButtonProps) => (
  <button
    type="button"
    tabIndex={-1}
    aria-label={label}
    disabled={isHidden}
    onClick={onClick}
    className="press absolute top-1/2 z-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-md transition-opacity duration-140 first-of-type:left-2 last-of-type:right-2 enabled:group-hover/strip:opacity-100 enabled:hover:bg-black/70 disabled:pointer-events-none"
  >
    {children}
  </button>
);

function Photo({ photo, post }: { photo: Media; post: PlainPost | undefined }) {
  const lightbox = useLightbox();
  return (
    <>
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
        className="photo-edge absolute inset-0 cursor-zoom-in rounded-[inherit] focus-visible:-outline-offset-2 disabled:cursor-default"
      >
        <img
          src={photo.small}
          alt={photo.alt}
          draggable={false}
          loading="lazy"
          className={fillClass}
        />
      </button>
      {post && (
        <span className="absolute bottom-2 left-2 z-1 flex">
          <AltButton>{photo.alt}</AltButton>
        </span>
      )}
    </>
  );
}

/** Keeps its shape, except for a photo that would be a pole or a ribbon. They open whole. */
function inFeed({ kind, width, height }: Media) {
  const narrowest = kind === "video" ? 9 / 16 : 3 / 4;
  const ratio = Math.min(Math.max(width / height, narrowest), 5 / 2);
  return { aspectRatio: ratio, width: `min(100%, ${Math.round(TALLEST * ratio)}px)` };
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
