import { Dialog } from "@base-ui/react/dialog";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  animate,
  AnimatePresence,
  domMax,
  LazyMotion,
  useIsPresent,
  usePresenceData,
  useReducedMotion,
  useTransform,
} from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";

import { PostBesidePhoto } from "#/features/post/post-page.tsx";
import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { photoSpring, settle } from "#/lib/motion.ts";
import { usePending } from "#/lib/posts.ts";
import { postQuery } from "#/lib/queries.ts";
import { scaled } from "#/lib/use-media.ts";
import type { Post } from "#/shared/contract.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "#/ui/icons.tsx";

import { fitPhoto, POST_WIDTH, useRoom } from "./lightbox-room.ts";
import { Slide } from "./lightbox-slide.tsx";
import type { Box, Showing } from "./lightbox.tsx";
import { PartWords } from "./part-words.tsx";
import { LikeAction } from "./post-actions.tsx";
import { postLink } from "./row.tsx";
import { useCamera } from "./use-camera.ts";

/** How far apart photos are while you go from one to the next. */
const GAP = 32;
/** When a photo that flies home is there, in seconds. */
const LANDED = 0.4;

export interface ViewerProps extends Omit<StageProps, "showing"> {
  showing: Showing | null;
}

/** The page is back in use as soon as closing starts. The photo flies home over it. */
export function Viewer({ showing, ...stage }: ViewerProps) {
  return (
    <LazyMotion features={domMax} strict>
      <Dialog.Root
        open={showing !== null}
        onOpenChange={(_, { reason, event }) => {
          // Escape in the reply box only leaves the box.
          const isInBox = event.target instanceof HTMLTextAreaElement;
          if (reason !== "escape-key" || !isInBox) stage.onClose();
        }}
      >
        <AnimatePresence custom={stage.returnTo}>
          {showing && (
            <Dialog.Portal keepMounted key="viewer">
              <Stage showing={showing} {...stage} />
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>
    </LazyMotion>
  );
}

interface StageProps {
  showing: Showing;
  returnTo: Box | null;
  onStep: (by: number) => void;
  onClose: () => void;
  /** The photo is back in its place, so the page can show its own again. */
  onLanded: () => void;
  onReturnFocus: () => false;
}

function Stage({ showing, returnTo, onStep, onClose, onLanded, onReturnFocus }: StageProps) {
  const { photos, index, post: opened, from } = showing;
  const photo = photos[index];
  // The page brought enough to start with. The rest follows, and so does what changes meanwhile.
  const { data: { post } = { post: opened } } = useQuery(postQuery(opened.id));
  const isPresent = useIsPresent();
  const isStill = useReducedMotion();
  const room = useRoom();
  const isWide = room.size === "wide";
  const popup = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [first] = useState(index);
  // A tap on a phone leaves only the photo.
  const [isBare, setBare] = useState(false);

  const width = room.width + GAP;
  const rest = -index * width;
  const canStep = (by: number) => photos[index + by] !== undefined;
  const camera = useCamera({
    stage,
    room,
    photo: photo ? fitPhoto(photo, room) : room,
    rest,
    canStep,
    onStep,
    onClose,
    onTap: () => setBare(!isBare),
  });
  const { row, x, y, scale, isClose, handlers } = camera;
  const pulled = useTransform(() => (scale.get() > 1 ? 0 : Math.abs(y.get())));
  const veil = useTransform(pulled, [0, 320], [1, 0.3]);
  // Everything around the photo makes way as soon as it is pulled.
  const surroundings = useTransform(pulled, [0, 60], [1, 0]);

  const lastWidth = useRef(width);
  useEffect(() => {
    // The window was resized. That is not a change to follow.
    if (isStill || lastWidth.current !== width) row.jump(rest);
    else void animate(row, rest, settle);
    lastWidth.current = width;
  }, [row, rest, width, isStill]);
  // On the way out the props stay as they were. Only this one says where it goes.
  const home: Box | null | undefined = usePresenceData();
  const landing = isStill || !home ? 0 : LANDED;
  const onLeave = useEffectEvent(() => {
    // The photo flies back from wherever it was pulled to.
    camera.goHome(isStill ? { duration: 0 } : photoSpring);
    return window.setTimeout(onLanded, landing * 1000);
  });
  useEffect(() => {
    if (isPresent) return;
    const timer = onLeave();
    return () => clearTimeout(timer);
  }, [isPresent]);

  if (!photo) return null;
  const position = `${index + 1} of ${photos.length}`;
  const step = (by: 1 | -1) => {
    if (!canStep(by)) return;
    camera.goHome(settle);
    onStep(by);
  };

  return (
    <Dialog.Popup
      ref={popup}
      initialFocus={popup}
      finalFocus={onReturnFocus}
      hidden={false}
      className={cn("fixed inset-0 z-30 outline-none", !isPresent && "pointer-events-none")}
      onKeyDown={({ key, target }) => {
        if (target instanceof HTMLTextAreaElement) return;
        if (key === "ArrowRight") step(1);
        if (key === "ArrowLeft") step(-1);
        if (key === "+" || key === "=") camera.zoomBy(1.6);
        if (key === "-") camera.zoomBy(1 / 1.6);
      }}
    >
      <Dialog.Title className="sr-only">
        {photo.alt || `Photo by ${opened.author.name}`}
      </Dialog.Title>
      <m.div style={{ opacity: veil }} className="absolute inset-0">
        <m.div
          className="absolute inset-0 bg-page"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isStill ? 0.12 : 0.22 }}
        />
      </m.div>

      <m.div
        ref={stage}
        {...handlers}
        // Its place can be half under the bars of the page, and those shouldn't jump over it.
        exit={{ opacity: 0, transition: { delay: landing, duration: 0.14 } }}
        // The next photo never shows through the post beside this one.
        className="absolute inset-y-0 left-0 cursor-zoom-out touch-none overflow-x-clip select-none"
        style={{ width: room.width }}
      >
        <m.div className="absolute inset-0" style={{ x, y, scale }}>
          <m.div className="absolute inset-0" style={{ x: row }}>
            {photos.map((item, at) =>
              // The ones beside it are fetched before anyone gets there.
              Math.abs(at - index) > 2 ? null : (
                <Slide
                  key={item.id}
                  photo={item}
                  box={fitPhoto(item, room)}
                  left={at * width}
                  opensFrom={at === first ? (from ?? "nowhere") : null}
                  isCurrent={at === index}
                  returnTo={returnTo}
                  isStill={isStill === true}
                  radius={room.size === "narrow" ? 0 : 10}
                />
              ),
            )}
          </m.div>
        </m.div>
      </m.div>

      <m.div style={{ opacity: surroundings }}>
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.16, delay: isStill ? 0 : 0.08 }}
        >
          <StageButton
            label="Close"
            onClick={onClose}
            className={cn(
              "top-[calc(env(safe-area-inset-top)+--spacing(4))] left-4 max-tablet:top-[calc(env(safe-area-inset-top)+--spacing(1))] max-tablet:left-1.5",
              isClose && "bg-page/80 text-ink backdrop-blur-md hover:bg-page!",
            )}
          >
            <CloseIcon />
          </StageButton>
          <div
            inert={isClose || isBare}
            className="transition-opacity duration-140 inert:opacity-0"
          >
            {photos.length > 1 && (
              <>
                <StageButton
                  label="Previous photo"
                  disabled={index === 0}
                  onClick={() => step(-1)}
                  className="top-1/2 left-4 -translate-y-1/2 max-tablet:hidden"
                >
                  <ChevronLeftIcon className="size-5" strokeWidth={1.25} />
                </StageButton>
                <StageButton
                  label="Next photo"
                  disabled={index === photos.length - 1}
                  onClick={() => step(1)}
                  className="top-1/2 -translate-y-1/2 max-tablet:hidden"
                  style={{ left: room.width - scaled(56) }}
                >
                  <ChevronRightIcon className="size-5" strokeWidth={1.25} />
                </StageButton>
              </>
            )}
            {isWide ? (
              photos.length > 1 && (
                <p
                  className="absolute bottom-3.5 left-0 text-center text-13 text-ink-3 tabular-nums"
                  style={{ width: room.width }}
                >
                  {position}
                </p>
              )
            ) : (
              <Caption post={isGone(post) ? opened : post}>{photos.length > 1 && position}</Caption>
            )}
          </div>
        </m.div>
        {isWide && (
          <m.aside
            aria-label="The post"
            data-narrow
            initial={isStill ? { opacity: 0 } : { opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ x: settle, opacity: { duration: 0.2 } }}
            className="absolute inset-y-0 right-0 overflow-y-auto overscroll-contain border-l border-line bg-page px-5 pb-8"
            style={{ width: scaled(POST_WIDTH) }}
          >
            <PostBesidePhoto post={post} />
          </m.aside>
        )}
      </m.div>
    </Dialog.Popup>
  );
}

/** Whose photo it is, where there is no room for the whole post. It leads back to it. */
function Caption({ post: cached, children }: { post: Post; children: ReactNode }) {
  const post = usePending(cached);
  const { author, parts } = post;
  return (
    <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+--spacing(3))] mx-auto flex h-11 max-w-150 items-center justify-between gap-6 px-4 text-14">
      <Link
        {...postLink(post)}
        className="press hit flex min-w-0 items-center gap-2 rounded-[3px] text-ink-2 hover:text-ink"
      >
        <Avatar person={author} size={20} />
        <span className="max-w-3/5 shrink-0 truncate font-strong text-ink">{author.name}</span>
        <span dir="auto" className="truncate">
          <PartWords part={parts[0]} />
        </span>
      </Link>
      <span className="flex shrink-0 items-center gap-5">
        <span className="text-13 text-ink-3 tabular-nums">{children}</span>
        <LikeAction post={post} />
      </span>
    </div>
  );
}

interface StageButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  className: string;
  style?: { left: number };
  children: ReactNode;
}

function StageButton({ label, disabled, onClick, className, ...props }: StageButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "press absolute flex size-10 items-center justify-center rounded-lg text-ink-2 enabled:hover:bg-fill enabled:hover:text-ink disabled:text-faint touch:size-11",
        className,
      )}
      {...props}
    />
  );
}
