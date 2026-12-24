import type { PointerEvent } from "react";

export const MOST_ZOOM = 5;
/** How soon the picture catches up with where it should be. */
const CATCH_UP_MS = 55;
/** How much of a pull past the edge gets through. */
const STRETCH = 0.35;

/** Where the middle of the picture is, seen from the middle of the frame, and how large it is. */
interface View {
  x: number;
  y: number;
  zoom: number;
}

const clamp = (value: number, most: number) => Math.min(Math.max(value, -most), most);

/**
 * Moves the picture outside of React, once per frame. A finger holds it directly. The wheel, the
 * keys and letting go only say where it should be, and it catches up from wherever it is.
 */
export function createMover(
  picture: { width: number; height: number },
  onZoom: (zoom: number) => void,
) {
  const { width, height } = picture;
  let parts: { stage: HTMLElement; frame: HTMLElement; image: HTMLElement };
  let shown: View = { x: 0, y: 0, zoom: 1 };
  let wanted: View = shown;
  let next = 0;
  let last = 0;
  const fingers = new Map<number, { x: number; y: number }>();

  /** At zoom 1 the picture just covers the frame. */
  const cover = () => Math.max(parts.frame.offsetWidth / width, parts.frame.offsetHeight / height);
  const room = (zoom: number) => ({
    x: (width * cover() * zoom - parts.frame.offsetWidth) / 2,
    y: (height * cover() * zoom - parts.frame.offsetHeight) / 2,
  });
  const inside = ({ x, y, zoom }: View): View => {
    const at = Math.min(Math.max(zoom, 1), MOST_ZOOM);
    const most = room(at);
    return { x: clamp(x, most.x), y: clamp(y, most.y), zoom: at };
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

  const goTo = (view: View) => {
    wanted = inside(view);
    onZoom(wanted.zoom);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown = wanted;
      draw();
    } else if (!next) {
      last = performance.now();
      next = requestAnimationFrame(step);
    }
  };

  /** The point under the finger or the mouse stays where it is. */
  const zoomed = (from: View, zoom: number, x = 0, y = 0): View => {
    const at = Math.min(Math.max(zoom, 1), MOST_ZOOM);
    const by = at / from.zoom;
    return { x: x - (x - from.x) * by, y: y - (y - from.y) * by, zoom: at };
  };

  const middle = () => {
    const { left, top, width: wide, height: high } = parts.frame.getBoundingClientRect();
    return { x: left + wide / 2, y: top + high / 2 };
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const { x, y } = middle();
    // Pinching on a touchpad comes as a wheel with Ctrl held, in much smaller steps.
    const by = Math.exp(-event.deltaY * (event.ctrlKey ? 0.012 : 0.0018));
    goTo(zoomed(wanted, wanted.zoom * by, event.clientX - x, event.clientY - y));
  };

  /** The middle of all fingers, and how far apart they are. */
  const spread = () => {
    const all = [...fingers.values()];
    const x = all.reduce((sum, finger) => sum + finger.x, 0) / all.length;
    const y = all.reduce((sum, finger) => sum + finger.y, 0) / all.length;
    return {
      x,
      y,
      apart: Math.hypot(...all.map((finger) => finger.x - x), ...all.map((finger) => finger.y - y)),
    };
  };

  // Where it is held, before it is kept inside its edges.
  let held: View = shown;
  const onPointerMove = (event: globalThis.PointerEvent) => {
    if (!fingers.has(event.pointerId)) return;
    const before = spread();
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = spread();
    const center = middle();
    held = { ...held, x: held.x + now.x - before.x, y: held.y + now.y - before.y };
    if (fingers.size > 1 && before.apart > 0)
      held = zoomed(
        held,
        (held.zoom * now.apart) / before.apart,
        now.x - center.x,
        now.y - center.y,
      );
    const edge = inside(held);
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
      parts = { stage, frame, image };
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
    zoomBy: (by: number) => goTo(zoomed(wanted, wanted.zoom * by)),
    zoomTo: (zoom: number) => goTo(zoomed(wanted, zoom)),
    /** The part of the picture that is in the frame. */
    frame: () => {
      const { x, y, zoom } = inside(wanted);
      const scale = cover() * zoom;
      const [across, down] = [parts.frame.offsetWidth / scale, parts.frame.offsetHeight / scale];
      return {
        left: width / 2 - x / scale - across / 2,
        top: height / 2 - y / scale - down / 2,
        width: across,
        height: down,
      };
    },
  };
}
