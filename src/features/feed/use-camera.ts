import { animate, type Transition, useMotionValue } from "motion/react";
import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { settle } from "#/lib/motion.ts";

interface Size {
  width: number;
  height: number;
}
interface Point {
  x: number;
  y: number;
}
/** Everything is moved by x and y, and larger around the middle of the stage. */
interface View extends Point {
  scale: number;
}

const HOME: View = { x: 0, y: 0, scale: 1 };
const MOST = 5;
/** What a double tap goes to. */
const CLOSE_UP = 2.5;
/** A finger that moved less than this only pressed. */
const SLOP = 6;
const DOUBLE_TAP_MS = 280;
/** How much things give when they are pulled past their edge. */
const GIVE = 0.25;
/** One step of a mouse wheel is this much at least. A trackpad sends many small ones. */
const NOTCH = 50;

const clamp = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), most);

interface CameraOptions {
  stage: RefObject<HTMLElement | null>;
  room: Size;
  /** The size of the photo when it isn't enlarged. It lies in the middle of the room. */
  photo: Size;
  /** Where the row of photos is when nobody touches it. */
  rest: number;
  canStep: (by: 1 | -1) => boolean;
  onStep: (by: 1 | -1) => void;
  onClose: () => void;
  /** One tap on the photo with a finger. */
  onTap: () => void;
}

/**
 * Looking at a row of photos through one camera. It swipes to the next photo, pulls away to close,
 * and comes closer with two fingers, a double tap or the wheel.
 */
export function useCamera(options: CameraOptions) {
  const { stage, room, photo, rest, canStep, onStep, onClose, onTap } = options;
  const [row, x, y, scale] = [
    useMotionValue(rest),
    useMotionValue(0),
    useMotionValue(0),
    useMotionValue(1),
  ];
  const [isClose, setClose] = useState(false);
  /** Where it is going, which is ahead of where it is while it moves. */
  const view = useRef(HOME);

  /** Without a transition it is under a finger, and may go past the edges for now. */
  const lookAt = (wanted: View, transition?: Transition) => {
    let next = wanted;
    if (transition) {
      const size = clamp(wanted.scale, 1, MOST);
      const [wide, high] = [
        Math.max(0, (photo.width * size - room.width) / 2),
        Math.max(0, (photo.height * size - room.height) / 2),
      ];
      next = { x: clamp(wanted.x, -wide, wide), y: clamp(wanted.y, -high, high), scale: size };
      void animate(x, next.x, transition);
      void animate(y, next.y, transition);
      void animate(scale, next.scale, transition);
    } else {
      x.set(next.x);
      y.set(next.y);
      scale.set(next.scale);
    }
    view.current = next;
    setClose(next.scale > 1);
  };

  /** What lies under `point` stays there. */
  const zoomAt = (point: Point, size: number, from: View): View => {
    const by = size / from.scale;
    const [left, top] = [point.x - room.width / 2, point.y - room.height / 2];
    return { x: left - (left - from.x) * by, y: top - (top - from.y) * by, scale: size };
  };

  const points = useRef(new Map<number, Point>());
  const start = useRef({ middle: { x: 0, y: 0 }, spread: 0, view: HOME, row: 0 });
  const doing = useRef<"swipe" | "pull" | "pan" | "pinch">(undefined);

  const fingers = () => {
    const [a = { x: 0, y: 0 }, b = a] = points.current.values();
    return {
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      spread: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };
  const begin = () => {
    // Stops each of them, and forgets how fast it went. Two fingers report one after the other, which
    // looks like a throw there and back.
    for (const value of [row, x, y, scale]) value.jump(value.get());
    start.current = {
      ...fingers(),
      view: { x: x.get(), y: y.get(), scale: scale.get() },
      row: row.get(),
    };
    view.current = start.current.view;
  };

  const onPointerDown = ({ pointerId, button, clientX, clientY }: PointerEvent) => {
    if (button !== 0 || points.current.size === 2) return;
    if (points.current.size === 0) doing.current = undefined;
    points.current.set(pointerId, { x: clientX, y: clientY });
    begin();
  };

  const onPointerMove = ({ pointerId, clientX, clientY, currentTarget }: PointerEvent) => {
    if (!points.current.has(pointerId)) return;
    points.current.set(pointerId, { x: clientX, y: clientY });
    const { middle, spread } = fingers();
    const { view: from, ...before } = start.current;
    const [right, down] = [middle.x - before.middle.x, middle.y - before.middle.y];

    if (points.current.size === 2) doing.current = "pinch";
    else if (doing.current === "pinch") {
      // One of two fingers is left, and goes on from here once it really moves.
      if (Math.hypot(right, down) < SLOP) return;
      begin();
      doing.current = "pan";
      return;
    } else if (!doing.current) {
      if (Math.hypot(right, down) < SLOP) return;
      const isSideways = Math.abs(right) > Math.abs(down);
      doing.current = isSideways ? "swipe" : "pull";
      if (from.scale > 1) doing.current = "pan";
      // Not sooner, or a press would seem to be on the stage and not on the photo.
      currentTarget.setPointerCapture(pointerId);
    }
    switch (doing.current) {
      case "swipe":
        row.set(before.row + right * (canStep(right < 0 ? 1 : -1) ? 1 : GIVE));
        break;
      case "pull":
        lookAt({ ...from, y: from.y + down });
        break;
      case "pan":
        lookAt({ ...from, x: from.x + right, y: from.y + down });
        break;
      case "pinch": {
        const size = clamp((from.scale * spread) / before.spread, 0.7, MOST * 1.2);
        const next = zoomAt(before.middle, size, from);
        lookAt({ ...next, x: next.x + right, y: next.y + down });
        break;
      }
    }
  };

  const onPointerUp = ({ pointerId }: PointerEvent) => {
    if (!points.current.delete(pointerId)) return;
    if (points.current.size > 0) {
      begin();
      doing.current = "pinch";
      return;
    }
    const [right, down] = [row.get() - start.current.row, y.get() - start.current.view.y];
    switch (doing.current) {
      case "swipe": {
        const by = right < 0 ? 1 : -1;
        const isFar = Math.abs(right) > room.width / 4 || Math.abs(row.getVelocity()) > 400;
        if (isFar && canStep(by)) onStep(by);
        else void animate(row, rest, settle);
        break;
      }
      case "pull":
        if (Math.abs(down) > 90 || Math.abs(y.getVelocity()) > 500) onClose();
        else lookAt(HOME, settle);
        break;
      case "pan":
        // Lets go with the speed it had.
        lookAt(
          {
            ...view.current,
            x: x.get() + x.getVelocity() * 0.12,
            y: y.get() + y.getVelocity() * 0.12,
          },
          settle,
        );
        break;
      case "pinch":
        lookAt(view.current, settle);
        break;
      case undefined:
        break;
    }
  };

  const tap = useRef({ at: 0, by: "mouse", timer: 0 });

  const onClick = ({ target, nativeEvent, clientX, clientY, timeStamp }: MouseEvent) => {
    // Letting go after a drag is not a press.
    if (doing.current) return;
    if (!(target instanceof HTMLImageElement)) onClose();
    else if (
      nativeEvent instanceof globalThis.PointerEvent &&
      nativeEvent.pointerType === "touch"
    ) {
      clearTimeout(tap.current.timer);
      const isDouble = timeStamp - tap.current.at < DOUBLE_TAP_MS;
      tap.current.at = isDouble ? 0 : timeStamp;
      if (isDouble)
        lookAt(isClose ? HOME : zoomAt({ x: clientX, y: clientY }, CLOSE_UP, view.current), settle);
      else tap.current.timer = window.setTimeout(onTap, DOUBLE_TAP_MS);
    } else if (isClose) lookAt(HOME, settle);
    else onClose();
  };
  useEffect(() => () => clearTimeout(tap.current.timer), []);

  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const size = view.current.scale * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0025));
    const next = zoomAt({ x: event.clientX, y: event.clientY }, clamp(size, 1, MOST), view.current);
    lookAt(
      next.scale === 1 ? HOME : next,
      Math.abs(event.deltaY) < NOTCH ? { duration: 0 } : settle,
    );
  });
  useEffect(() => {
    const element = stage.current;
    // React listens in a way that can't keep the browser from zooming the whole page.
    const listen = (event: WheelEvent) => onWheel(event);
    element?.addEventListener("wheel", listen, { passive: false });
    return () => element?.removeEventListener("wheel", listen);
  }, [stage]);

  return {
    row,
    x,
    y,
    scale,
    isClose,
    goHome: (transition: Transition) => lookAt(HOME, transition),
    zoomBy: (factor: number) =>
      lookAt(
        zoomAt(
          { x: room.width / 2, y: room.height / 2 },
          view.current.scale * factor,
          view.current,
        ),
        settle,
      ),
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onClick,
    },
  };
}
