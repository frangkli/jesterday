import { createContext, type ReactNode, use, useEffect, useEffectEvent, useState } from "react";

import { useLayer } from "#/lib/layers.ts";
import { toast } from "#/lib/toast.ts";
import type { Media, Post } from "#/shared/contract.ts";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Opening {
  post: Post;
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
export const photosOf = ({ parts }: Post) =>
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

/** After the pages, which are fetched ahead of time as well. See fetch-pages.ts. */
const LATER_MS = 3_000;

/** Dragging and flying photos take a lot of code, so it comes later. Undefined when it can't come. */
const loadViewer = () => import("./lightbox-viewer.tsx").catch(() => undefined);

export function LightboxProvider({ children }: { children: ReactNode }) {
  const [viewer, setViewer] = useState<Awaited<ReturnType<typeof loadViewer>>>();
  const [showing, setShowing] = useState<Showing | null>(null);
  const [away, setAway] = useState<string | null>(null);
  const [returnTo, setReturnTo] = useState<Box | null>(null);

  const prepare = async () => {
    const loaded = await loadViewer();
    setViewer(loaded);
    return loaded;
  };
  // In the quiet after the page, so the first photo opens at once, also without a connection.
  const prepareLater = useEffectEvent(prepare);
  useEffect(() => {
    const timer = setTimeout(() => void prepareLater(), LATER_MS);
    return () => clearTimeout(timer);
  }, []);

  const open = async ({ thumbnail, photo, ...opening }: Opening) => {
    if (!viewer && !(await prepare()))
      return toast("The photo didn’t open. Check your connection.", undefined, "note");
    const photos = photosOf(opening.post);
    const index = Math.max(
      0,
      photos.findIndex(({ id }) => id === photo),
    );
    setShowing({ ...opening, photos, index, from: thumbnail ? boxOf(thumbnail) : null });
    setAway(photo);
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
    <LightboxContext
      value={{ open: (opening) => void open(opening), close, prepare: () => void prepare(), away }}
    >
      {children}
      {viewer && (
        <viewer.Viewer
          showing={showing}
          returnTo={returnTo}
          onStep={step}
          onClose={showing?.route ? showing.route.onClose : close}
          onLanded={() => setAway(null)}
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
