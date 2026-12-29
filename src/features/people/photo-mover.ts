import type { PointerEvent } from "react";

import {
  clamp,
  handOf,
  keepInside,
  MOST_ZOOM,
  partInside,
  type Point,
  type Size,
  wheelZoom,
  zoomAt,
  type ZoomView,
} from "#/lib/zoom.ts";

/** How soon the picture catches up with where it should be. */
const CATCH_UP_MS = 55;
/** How much of a pull past the edge gets through. */
const STRETCH = 0.35;
/** For each pixel that a wheel or two fingers on a touchpad report. */
const SPEED = { wheel: 0.0018, pinch: 0.012 };

/**
 * Moves the picture outside of React, once per frame. A finger holds it directly. The wheel, the
 * keys and letting go only say where it should be, and it catches up from wherever it is.
 */
export function createMover(picture: Size, onZoom: (zoom: number) => void) {
  let parts: { frame: HTMLElement; image: HTMLElement };
  let shown: ZoomView = { x: 0, y: 0, zoom: 1 };
  let wanted: ZoomView = shown;
  let next = 0;
  let last = 0;
  const fingers = new Map<number, Point>();

  const sizeOfFrame = () => ({
    width: parts.frame.offsetWidth,
    height: parts.frame.offsetHeight,
  });
  /** At zoom 1 the picture just covers the frame. */
  const cover = () => {
    const { width, height } = sizeOfFrame();
    return Math.max(width / picture.width, height / picture.height);
  };
  const withinReach = (view: ZoomView) => {
    const [width, height] = [picture.width * cover(), picture.height * cover()];
    return keepInside(view, { width, height }, sizeOfFrame());
  };

  const draw = () => {
    const { x, y, zoom } = shown;
    parts.image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${cover() * zoom})`;
  };

  const step = (time: number) => {
    const share = 1 - Math.exp(-(time - last) / CATCH_UP_MS);
    last = time;
    const toward = (from: number, to: number, close: number) =>
      Math.abs(to - from) < close ? to : from + (to - from) * share;
    shown = {
      x: toward(shown.x, wanted.x, 0.1),
      y: toward(shown.y, wanted.y, 0.1),
      zoom: toward(shown.zoom, wanted.zoom, 0.001),
    };
    draw();
    const isThere = shown.x === wanted.x && shown.y === wanted.y && shown.zoom === wanted.zoom;
    next = isThere ? 0 : requestAnimationFrame(step);
  };

  const goTo = (view: ZoomView) => {
    wanted = withinReach(view);
    onZoom(wanted.zoom);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown = wanted;
      draw();
    } else if (!next) {
      last = performance.now();
      next = requestAnimationFrame(step);
    }
  };

  const zoomed = (zoom: number, point: Point = { x: 0, y: 0 }, from = wanted) =>
    zoomAt(point, clamp(zoom, 1, MOST_ZOOM), from);
  const fromMiddle = (x: number, y: number) => {
    const { left, top, width, height } = parts.frame.getBoundingClientRect();
    return { x: x - left - width / 2, y: y - top - height / 2 };
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const point = fromMiddle(event.clientX, event.clientY);
    goTo(zoomed(wanted.zoom * wheelZoom(event, SPEED), point));
  };

  // Where it is held, before it is kept inside its edges.
  let held: ZoomView = shown;
  const onPointerMove = (event: globalThis.PointerEvent) => {
    if (!fingers.has(event.pointerId)) return;
    const before = handOf([...fingers.values()]);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = handOf([...fingers.values()]);
    held = { ...held, x: held.x + now.x - before.x, y: held.y + now.y - before.y };
    if (before.spread > 0)
      held = zoomed((held.zoom * now.spread) / before.spread, fromMiddle(now.x, now.y), held);
    const edge = withinReach(held);
    cancelAnimationFrame(next);
    next = 0;
    shown = {
      x: edge.x + (held.x - edge.x) * STRETCH,
      y: edge.y + (held.y - edge.y) * STRETCH,
      zoom: edge.zoom,
    };
    wanted = shown;
    onZoom(shown.zoom);
    draw();
  };
  const onPointerEnd = ({ pointerId }: globalThis.PointerEvent) => {
    if (fingers.delete(pointerId) && fingers.size === 0) goTo(shown);
  };

  return {
    attach: (stage: HTMLElement, frame: HTMLElement, image: HTMLElement) => {
      parts = { frame, image };
      draw();
      const listeners = new AbortController();
      const { signal } = listeners;
      // React's own wheel listener is passive, so the page behind would scroll along.
      stage.addEventListener("wheel", onWheel, { signal, passive: false });
      addEventListener("pointermove", onPointerMove, { signal });
      addEventListener("pointerup", onPointerEnd, { signal });
      addEventListener("pointercancel", onPointerEnd, { signal });
      const resized = new ResizeObserver(() => goTo(wanted));
      resized.observe(frame);
      return () => {
        listeners.abort();
        resized.disconnect();
        cancelAnimationFrame(next);
        next = 0;
      };
    },
    hold: ({ pointerId, clientX, clientY, button }: PointerEvent) => {
      if (button !== 0) return;
      cancelAnimationFrame(next);
      next = 0;
      held = shown;
      fingers.set(pointerId, { x: clientX, y: clientY });
    },
    pan: (x: number, y: number) => goTo({ ...wanted, x: wanted.x + x, y: wanted.y + y }),
    zoomBy: (by: number) => goTo(zoomed(wanted.zoom * by)),
    zoomTo: (zoom: number) => goTo(zoomed(zoom)),
    /** The part of the picture that is in the frame. */
    chosen: () => {
      const view = withinReach(wanted);
      return partInside(sizeOfFrame(), view, cover() * view.zoom, picture);
    },
  };
}
