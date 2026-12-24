import { createContext, type ReactNode, use, useState } from "react";

import type { Media, PlainPost } from "#/shared/contract.ts";
import { useLayer } from "#/state/layers.ts";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Opening {
  post: PlainPost;
  /** The id of the photo to start with. */
  photo: string;
  thumbnail?: HTMLElement;
  byKeyboard?: boolean;
  /**
   * For a photo opened by its own address: there is no page to go back to, so moving on is up to
   * the route.
   */
  route?: { onStep: (number: number) => void; onClose: () => void };
}

export interface Showing extends Omit<Opening, "photo" | "thumbnail"> {
  photos: Media[];
  index: number;
  /** Where it comes from. Without a place it fades in. */
  from: Box | null;
}

interface Lightbox {
  open: (opening: Opening) => void;
  close: () => void;
  /** Fetches the viewer, for when someone looks like they are about to open a photo. */
  prepare: () => void;
  /** The photo that is out of its place in the feed right now. */
  away: string | null;
}

const LightboxContext = createContext<Lightbox | null>(null);

export function useLightbox() {
  const lightbox = use(LightboxContext);
  if (!lightbox) throw new Error("useLightbox needs a LightboxProvider above it");
  return lightbox;
}

/** Every photo of a post in order, whichever part it is in. Their addresses count from 1. */
export const photosOf = ({ parts }: PlainPost) =>
  parts.flatMap(({ media }) => media.filter(({ kind }) => kind === "image"));

const boxOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
};

/** The same photo can be on the page twice, so the one in sight comes first. */
export function thumbnailOf(id: string | null) {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-photo="${id}"]`)];
  const isInSight = (element: HTMLElement) => {
    const { top, bottom } = element.getBoundingClientRect();
    return bottom > 0 && top < innerHeight;
  };
  return all.find(isInSight) ?? all[0];
}

/** Dragging and flying photos take a lot of code, so it only comes when there is a photo to open. */
const loadViewer = async () => await import("./lightbox-viewer.tsx");

export function LightboxProvider({ children }: { children: ReactNode }) {
  const [viewer, setViewer] = useState<Awaited<ReturnType<typeof loadViewer>>>();
  const [showing, setShowing] = useState<Showing | null>(null);
  const [away, setAway] = useState<string | null>(null);
  const [returnTo, setReturnTo] = useState<Box | null>(null);

  const prepare = async () => {
    if (!viewer) setViewer(await loadViewer());
  };

  const open = ({ thumbnail, photo, ...opening }: Opening) => {
    const show = () => {
      const photos = photosOf(opening.post);
      const index = Math.max(
        0,
        photos.findIndex(({ id }) => id === photo),
      );
      setShowing({ ...opening, photos, index, from: thumbnail ? boxOf(thumbnail) : null });
      setAway(photo);
    };
    if (viewer) show();
    else void prepare().then(show);
  };

  const close = () => {
    // The feed may have scrolled or resized, so ask where the photo belongs now.
    const thumbnail = thumbnailOf(away);
    // In a strip it may have gone out of sight.
    thumbnail?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "instant" });
    setReturnTo(thumbnail ? boxOf(thumbnail) : null);
    setShowing(null);
  };

  const step = (by: number) => {
    if (!showing) return;
    const index = showing.index + by;
    const next = showing.photos[index];
    if (!next) return;
    setShowing({ ...showing, index });
    setAway(next.id);
    showing.route?.onStep(index + 1);
  };

  const address =
    showing && `/${showing.post.author.handle}/post/${showing.post.id}/photo/${showing.index + 1}`;
  useLayer(showing !== null && !showing.route, close, address ?? undefined);

  return (
    <LightboxContext value={{ open, close, prepare: () => void prepare(), away }}>
      {children}
      {viewer && (
        <viewer.Viewer
          showing={showing}
          returnTo={returnTo}
          onStep={step}
          onClose={showing?.route ? showing.route.onClose : close}
          onGone={() => setAway(null)}
          // To the photo you were looking at, with a ring only if you got here by keyboard.
          onReturnFocus={() => {
            const thumbnail = thumbnailOf(away);
            // A moment later, because React ends this change by giving the keyboard back to the dialog.
            queueMicrotask(() =>
              thumbnail?.focus({ preventScroll: true, focusVisible: showing?.byKeyboard ?? false }),
            );
            return false;
          }}
        />
      )}
    </LightboxContext>
  );
}
