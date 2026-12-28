import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { cn } from "#/lib/cn.ts";
import { formatSeconds } from "#/lib/dates.ts";
import { cancelUpload, retryUpload, useUpload } from "#/lib/media/uploads.ts";
import { quick, settle } from "#/lib/motion.ts";
import type { Attachment } from "#/state/draft.ts";
import { PlayIcon, SmallCloseIcon } from "#/ui/icons.tsx";

const GAP = 3;
/** One photo is shown whole, but never so tall that the button to post it leaves the screen. */
const TALLEST = 266;
const NARROW = 400;
/** A finger that rests this long picks a photo up. Before that it scrolls the page. */
const HOLD_MS = 220;
/** How far above and below the others a photo can be pulled: not under the bar at the top of a phone. */
const REACH = 36;
/** A mouse that moves less than this only clicked. */
const SLIP = 4;

const NAMES = { image: "Photo", gif: "GIF", video: "Video" };
export const nameOf = ({ shown }: Attachment) => NAMES[shown.kind];

/** Where each one goes, and how tall that is altogether. Squares, so all of them are easy to grab. */
function layOut(media: Attachment[], width: number) {
  const [first] = media;
  if (media.length === 1 && first) {
    const ratio = first.shown.width / first.shown.height;
    const wide = Math.round(Math.min(width, TALLEST * ratio));
    return { size: { width: wide, height: Math.round(wide / ratio) }, columns: 1 };
  }
  const most = width < NARROW ? 3 : 4;
  // With one too many for a row, that one would stand alone below the others.
  const columns = media.length === most + 1 ? most - 1 : Math.min(media.length, most);
  const side = (width - GAP * (columns - 1)) / columns;
  return { size: { width: side, height: side }, columns };
}

interface Drag {
  key: string;
  x: number;
  y: number;
}

interface AttachmentsProps {
  media: Attachment[];
  onChange: (media: Attachment[]) => void;
  onDescribe: (key: string) => void;
}

/** The photos of a part. They can be pulled into another order, taken away and described. */
export function Attachments({ media, onChange, onDescribe }: AttachmentsProps) {
  const box = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** The one that was in hand last. It lies over the others until it is back in its place. */
  const [top, setTop] = useState("");
  const { size, columns } = layOut(media, width);
  const rows = Math.ceil(media.length / columns);
  const step = { x: size.width + GAP, y: size.height + GAP };

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setWidth(element.offsetWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const move = (key: string, to: number) => {
    const from = media.findIndex((one) => one.key === key);
    const one = media[from];
    const target = Math.min(Math.max(to, 0), media.length - 1);
    if (one && target !== from) onChange(media.toSpliced(from, 1).toSpliced(target, 0, one));
  };

  const remove = (key: string) => {
    const index = media.findIndex((one) => one.key === key);
    const next = media[index + 1] ?? media[index - 1];
    // The keyboard goes to the one that takes its place.
    box.current?.querySelector<HTMLElement>(`[data-key="${next?.key}"] button`)?.focus();
    cancelUpload(key);
    onChange(media.filter((one) => one.key !== key));
  };

  const onDrag = (to: Drag) => {
    // Never past the sides, or the page would get wider.
    const x = Math.min(Math.max(to.x, 0), width - size.width);
    const y = Math.min(Math.max(to.y, -REACH), (rows - 1) * step.y + REACH);
    setDrag({ key: to.key, x, y });
    setTop(to.key);
    move(to.key, Math.round(y / step.y) * columns + Math.round(x / step.x));
  };

  return (
    <ul ref={box} className="relative mt-3" style={{ height: rows * step.y - GAP }}>
      {width > 0 && (
        <AnimatePresence initial={false}>
          {media.map((one, index) => {
            const held = drag?.key === one.key ? drag : null;
            const place = held ?? {
              x: (index % columns) * step.x,
              y: Math.floor(index / columns) * step.y,
            };
            return (
              <m.li
                key={one.key}
                data-key={one.key}
                className={cn("absolute top-0 left-0", one.key === top && "z-1")}
                initial={{ ...place, ...size, opacity: 0, scale: 0.94 }}
                animate={{ x: place.x, y: place.y, ...size, opacity: 1, scale: held ? 1.03 : 1 }}
                exit={{ opacity: 0, scale: 0.94, transition: quick }}
                transition={held ? { ...settle, x: { duration: 0 }, y: { duration: 0 } } : settle}
              >
                <Tile
                  one={one}
                  label={`${nameOf(one)}${media.length > 1 ? ` ${index + 1} of ${media.length}` : ""}`}
                  canMove={media.length > 1}
                  isHeld={held !== null}
                  place={place}
                  onDrag={(at) => onDrag({ key: one.key, ...at })}
                  onDrop={() => setDrag(null)}
                  onStep={(by) => move(one.key, index + by)}
                  onRemove={() => remove(one.key)}
                  onDescribe={() => onDescribe(one.key)}
                />
              </m.li>
            );
          })}
        </AnimatePresence>
      )}
    </ul>
  );
}

interface Point {
  x: number;
  y: number;
}

interface TileProps {
  one: Attachment;
  label: string;
  canMove: boolean;
  isHeld: boolean;
  place: Point;
  onDrag: (at: Point) => void;
  onDrop: () => void;
  /** By one, or by a row. */
  onStep: (by: number) => void;
  onRemove: () => void;
  onDescribe: () => void;
}

function Tile({
  one,
  label,
  canMove,
  isHeld,
  place,
  onDrag,
  onDrop,
  onStep,
  onRemove,
  onDescribe,
}: TileProps) {
  const button = useRef<HTMLButtonElement>(null);
  /** Where the finger went down, and where the photo was then. */
  const start = useRef<{ pointer: number; finger: Point; tile: Point } | null>(null);
  const holding = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isPulled = useRef(false);

  // Once a photo is in hand, the page under the finger has to stay where it is.
  useEffect(() => {
    const element = button.current;
    const keepStill = (event: TouchEvent) => {
      if (isPulled.current) event.preventDefault();
    };
    element?.addEventListener("touchmove", keepStill, { passive: false });
    return () => element?.removeEventListener("touchmove", keepStill);
  }, []);
  useEffect(() => () => clearTimeout(holding.current), []);
  // After every render: when it changes places with another one, the browser forgets whose finger it is.
  useLayoutEffect(() => {
    if (isHeld && start.current) button.current?.setPointerCapture(start.current.pointer);
  });

  const letGo = () => {
    clearTimeout(holding.current);
    start.current = null;
    if (isPulled.current) onDrop();
  };

  const onPointerDown = (event: PointerEvent) => {
    isPulled.current = false;
    if (!canMove || event.button !== 0) return;
    start.current = {
      pointer: event.pointerId,
      finger: { x: event.clientX, y: event.clientY },
      tile: { x: place.x, y: place.y },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType === "mouse") return;
    holding.current = setTimeout(() => {
      isPulled.current = true;
      onDrag(place);
    }, HOLD_MS);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!start.current) return;
    const { finger, tile } = start.current;
    const [x, y] = [event.clientX - finger.x, event.clientY - finger.y];
    if (!isPulled.current) {
      if (Math.hypot(x, y) < SLIP) return;
      if (event.pointerType !== "mouse") {
        letGo();
        return;
      }
      isPulled.current = true;
    }
    onDrag({ x: tile.x + x, y: tile.y + y });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by || !canMove) return;
    event.preventDefault();
    onStep(by);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`${label}. ${one.alt || "Describe it"}`}
        aria-keyshortcuts={canMove ? "ArrowLeft ArrowRight" : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onContextMenu={(event) => isPulled.current && event.preventDefault()}
        onKeyDown={onKeyDown}
        onClick={() => {
          // Letting go after a pull is not a click.
          if (!isPulled.current) onDescribe();
          isPulled.current = false;
        }}
        className={cn(
          "photo-edge absolute inset-0 rounded-xl transition-shadow duration-200 select-none",
          isHeld ? "cursor-grabbing shadow-floating" : canMove && "cursor-grab",
        )}
        style={{ backgroundColor: one.shown.color ?? "var(--fill)" }}
      >
        <Picture one={one} />
      </button>
      <span
        className={cn(
          "pointer-events-none absolute bottom-2 left-2 rounded-[5px] bg-black/60 px-1.5 text-11 leading-5 font-medium text-white transition-opacity duration-140",
          isHeld && "opacity-0",
        )}
      >
        {one.alt ? "Alt" : "Describe"}
      </span>
      <Sending one={one} />
      <button
        type="button"
        aria-label={`Remove ${label.toLowerCase()}`}
        onClick={onRemove}
        className="press hit absolute! top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-black/75 max-tablet:size-7"
      >
        <SmallCloseIcon />
      </button>
    </>
  );
}

const fill = "size-full rounded-[inherit] object-cover dark:brightness-92";

/** GIFs from a search are silent videos. One from a file is a picture like any other. */
export const isFilm = ({ kind, url }: Attachment["shown"]) =>
  kind === "gif" && !/^blob:|\.gif$/.test(url);

function Picture({ one: { shown, saved, alt } }: { one: Attachment }) {
  if (isFilm(shown))
    return (
      <video src={shown.url} aria-label={alt} autoPlay muted loop playsInline className={fill} />
    );
  return (
    <>
      <img src={shown.poster ?? shown.small} alt="" draggable={false} className={fill} />
      {shown.kind === "video" && saved && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md">
            <PlayIcon />
          </span>
          {saved.seconds !== null && (
            <span className="absolute right-2 bottom-2 rounded-[5px] bg-black/60 px-1.5 text-11 leading-5 font-medium text-white tabular-nums">
              {formatSeconds(saved.seconds)}
            </span>
          )}
        </span>
      )}
    </>
  );
}

const RADIUS = 13;
const AROUND = 2 * Math.PI * RADIUS;

/** Lies over a photo until it is on the server. */
function Sending({ one }: { one: Attachment }) {
  const upload = useUpload(one.key);
  return (
    <AnimatePresence initial={false}>
      {upload && (
        <m.span
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-black/35"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={quick}
        >
          {upload.hasFailed ? (
            <button
              type="button"
              onClick={() => retryUpload(one.key)}
              className="press hit pointer-events-auto h-8 rounded-lg bg-black/60 px-2.5 text-13 font-medium text-white backdrop-blur-md hover:bg-black/75"
            >
              Try again
            </button>
          ) : (
            <svg
              role="progressbar"
              aria-label="Uploading"
              aria-valuenow={Math.round(upload.progress * 100)}
              width={32}
              height={32}
              viewBox="0 0 32 32"
              fill="none"
              stroke="white"
              strokeWidth={3}
              className="-rotate-90"
            >
              <circle cx={16} cy={16} r={RADIUS} opacity={0.3} />
              <circle
                cx={16}
                cy={16}
                r={RADIUS}
                strokeLinecap="round"
                strokeDasharray={AROUND}
                strokeDashoffset={AROUND * (1 - Math.max(upload.progress, 0.04))}
                className="transition-[stroke-dashoffset] duration-200 ease-soft"
              />
            </svg>
          )}
        </m.span>
      )}
    </AnimatePresence>
  );
}
