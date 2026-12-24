import { Dialog } from "@base-ui/react/dialog";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  animate,
  AnimatePresence,
  domMax,
  LazyMotion,
  type PanInfo,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import * as m from "motion/react-m";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { isGone } from "#/lib/cache.ts";
import { cn } from "#/lib/cn.ts";
import { photo as spring, quick, settle } from "#/lib/motion.ts";
import { usePending } from "#/lib/posts.ts";
import { postQuery } from "#/lib/queries.ts";
import type { Media, PlainPost } from "#/shared/contract.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "#/ui/icons.tsx";

import type { Box, Showing } from "./lightbox.tsx";
import { LikeAction } from "./post-actions.tsx";
import { postLink } from "./row.tsx";

const isNarrow = () => innerWidth < 720;

/** The largest the photo can be on this screen without cropping it. */
function fit({ width, height }: Media): Box {
  const maxWidth = isNarrow() ? innerWidth : innerWidth - 176;
  // Leaves room for the line underneath, and on a phone for the arrows below that.
  const maxHeight = innerHeight - (isNarrow() ? 200 : 120);
  const scale = Math.min(maxWidth / width, maxHeight / height, 1);
  const size = { width: Math.round(width * scale), height: Math.round(height * scale) };
  return {
    ...size,
    left: Math.round((innerWidth - size.width) / 2),
    top: Math.round((innerHeight - size.height) / 2),
  };
}

export interface ViewerProps extends Omit<StageProps, "showing"> {
  showing: Showing | null;
  /** Once the photo is back in its place. */
  onGone: () => void;
}

/** The page is back in use as soon as closing starts. The photo flies home over it. */
export function Viewer({ showing, onGone, ...stage }: ViewerProps) {
  return (
    <LazyMotion features={domMax} strict>
      <Dialog.Root open={showing !== null} onOpenChange={(isOpen) => !isOpen && stage.onClose()}>
        <AnimatePresence custom={stage.returnTo} onExitComplete={onGone}>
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
  onReturnFocus: () => false;
}

/** How far apart photos sit while you swipe between them. */
const GAP = 16;

function Stage({ showing, returnTo, onStep, onClose, onReturnFocus }: StageProps) {
  const { photos, index, post, from } = showing;
  const photo = photos[index];
  const isPresent = useIsPresent();
  const isStill = useReducedMotion();
  const [, setSize] = useState(0);
  // A swipe has already moved the next photo into place, so the change itself must not animate.
  const [swiped, setSwiped] = useState(false);
  const dragged = useRef(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const veil = useTransform(y, [-320, 0, 320], [0.3, 1, 0.3]);
  // Everything around the photo makes way as soon as it is pulled.
  const surroundings = useTransform(y, [-60, 0, 60], [0, 1, 0]);

  useEffect(() => {
    const onResize = () => setSize((count) => count + 1);
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  if (!photo) return null;
  const to = fit(photo);
  const position = `${index + 1} of ${photos.length}`;
  const open = { ...to, borderRadius: isNarrow() ? 0 : 10 };

  const step = (by: number) => {
    setSwiped(false);
    onStep(by);
  };

  const onDragEnd = async (_: unknown, { offset, velocity }: PanInfo) => {
    if (Math.abs(offset.y) > Math.abs(offset.x)) {
      if (Math.abs(offset.y) > 90 || Math.abs(velocity.y) > 500) onClose();
      return;
    }
    const by = offset.x < 0 ? 1 : -1;
    const far = Math.abs(offset.x) > innerWidth / 4 || Math.abs(velocity.x) > 400;
    if (!far || !photos[index + by]) return;
    await animate(x, -by * (innerWidth + GAP), settle);
    flushSync(() => {
      setSwiped(true);
      onStep(by);
    });
    x.set(0);
    requestAnimationFrame(() => setSwiped(false));
  };

  return (
    <Dialog.Popup
      finalFocus={onReturnFocus}
      hidden={false}
      className={cn("fixed inset-0 z-50 outline-none", !isPresent && "pointer-events-none")}
      onKeyDown={({ key }) => {
        if (key === "ArrowRight") step(1);
        if (key === "ArrowLeft") step(-1);
      }}
    >
      <Dialog.Title className="sr-only">{photo.alt || `Photo by ${post.author.name}`}</Dialog.Title>
      <m.div style={{ opacity: veil }} className="absolute inset-0">
        <m.button
          type="button"
          tabIndex={-1}
          aria-label="Close"
          onClick={onClose}
          className="absolute inset-0 cursor-zoom-out bg-page"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isStill ? 0.12 : 0.22 }}
        />
      </m.div>

      <m.button
        type="button"
        onClick={() => {
          // Letting go after a drag is not a click.
          if (dragged.current) dragged.current = false;
          else onClose();
        }}
        aria-label={photo.alt ? `${photo.alt}. Close` : "Close"}
        data-undo={`[data-photo="${photo.id}"]`}
        className="absolute cursor-zoom-out touch-none outline-none"
        style={{ x, y }}
        drag={photos.length > 1 && isNarrow() ? true : "y"}
        dragDirectionLock
        dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
        // The photo stays under the finger, and pulls back only where there is nothing more.
        dragElastic={{
          top: 1,
          bottom: 1,
          left: photos[index + 1] ? 1 : 0.2,
          right: photos[index - 1] ? 1 : 0.2,
        }}
        // A finger that pulled the photo doesn't click afterwards, so this can't wait for one.
        onPointerDown={() => {
          dragged.current = false;
        }}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={(event, pan) => void onDragEnd(event, pan)}
        custom={returnTo}
        variants={
          isStill
            ? {
                closed: { ...open, opacity: 0 },
                open: { ...open, opacity: 1 },
                leave: { opacity: 0, transition: { duration: 0.12 } },
              }
            : {
                closed: from ? { ...from, borderRadius: 12 } : { ...open, opacity: 0, scale: 0.97 },
                open: { ...open, opacity: 1, scale: 1 },
                // Always flies, even right after a swipe, which puts photos in place without moving.
                leave: (box: Box | null) => ({
                  ...(box ? { ...box, x: 0, y: 0, borderRadius: 12 } : { opacity: 0, scale: 0.97 }),
                  transition: spring,
                }),
              }
        }
        initial="closed"
        animate="open"
        exit="leave"
        transition={isStill ? { duration: 0.12 } : swiped ? { duration: 0 } : spring}
      >
        <AnimatePresence initial={false}>
          <m.img
            key={photo.id}
            src={photo.url}
            alt={photo.alt}
            draggable={false}
            // The small copy is already here, and shows until the large one is.
            className="absolute inset-0 size-full rounded-[inherit] bg-cover bg-center object-cover"
            style={{ backgroundImage: `url("${photo.small}")` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={swiped ? { duration: 0 } : quick}
          />
        </AnimatePresence>
        {isPresent &&
          isNarrow() &&
          [-1, 1].map((by) => {
            const beside = photos[index + by];
            if (!beside) return null;
            const box = fit(beside);
            return (
              <img
                key={by}
                src={beside.url}
                alt=""
                draggable={false}
                className="absolute max-w-none object-cover"
                style={{
                  width: box.width,
                  height: box.height,
                  left: box.left - to.left + by * (innerWidth + GAP),
                  top: box.top - to.top,
                }}
              />
            );
          })}
      </m.button>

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
            className="top-[calc(env(safe-area-inset-top)+16px)] right-4 max-tablet:top-[calc(env(safe-area-inset-top)+4px)] max-tablet:right-1.5"
          >
            <CloseIcon />
          </StageButton>
          <Caption post={post} under={to}>
            {photos.length > 1 && position}
          </Caption>
          {photos.length > 1 && (
            <>
              <StageButton
                label="Previous photo"
                disabled={index === 0}
                onClick={() => step(-1)}
                className="left-5 max-tablet:bottom-[calc(env(safe-area-inset-bottom)+20px)] tablet:top-1/2 tablet:-translate-y-1/2"
              >
                <ChevronLeftIcon className="size-5" strokeWidth={1.25} />
              </StageButton>
              <StageButton
                label="Next photo"
                disabled={index === photos.length - 1}
                onClick={() => step(1)}
                className="right-5 max-tablet:bottom-[calc(env(safe-area-inset-bottom)+20px)] tablet:top-1/2 tablet:-translate-y-1/2"
              >
                <ChevronRightIcon className="size-5" strokeWidth={1.25} />
              </StageButton>
              <p
                // On a computer it sits in the line under the photo instead.
                className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+31px)] text-center text-13 text-ink-3 tabular-nums tablet:hidden"
              >
                {position}
              </p>
            </>
          )}
        </m.div>
      </m.div>
    </Dialog.Popup>
  );
}

/** Whose photo it is, in the same places as in the feed. It leads back to the post. */
interface CaptionProps {
  post: PlainPost;
  under: Box;
  children: ReactNode;
}

function Caption({ post: opened, under, children }: CaptionProps) {
  // From the cache, so a like given here shows here.
  const { data } = useQuery(postQuery(opened.id));
  const post = usePending(data && !isGone(data.post) ? data.post : opened);
  const { author, parts } = post;
  return (
    <div
      className="absolute flex items-center justify-between gap-6 text-14 max-tablet:px-4"
      style={{ left: under.left, top: under.top + under.height + 10, width: under.width }}
    >
      <Link
        {...postLink(post)}
        className="press hit flex min-w-0 items-center gap-2 rounded-[3px] text-ink-2 hover:text-ink"
      >
        <Avatar person={author} size={20} />
        <span className="font-strong whitespace-nowrap text-ink">{author.name}</span>
        <span className="truncate">{parts[0]?.text}</span>
      </Link>
      <span className="flex shrink-0 items-center gap-6">
        <span className="text-13 text-ink-3 tabular-nums max-tablet:hidden">{children}</span>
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
  children: ReactNode;
}

function StageButton({ label, disabled, onClick, className, children }: StageButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "press absolute flex size-10 items-center justify-center rounded-lg text-ink-2 enabled:hover:bg-fill enabled:hover:text-ink disabled:text-faint",
        className,
      )}
    >
      {children}
    </button>
  );
}
