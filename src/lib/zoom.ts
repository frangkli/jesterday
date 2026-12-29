/* A picture that someone moves around and zooms, in the photo viewer and when they crop one. All of
 * it is measured from the middle of the frame they see it through. */

export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
/** Where the middle of the picture is, and how much larger it is than at first. */
export interface ZoomView extends Point {
  zoom: number;
}

export const MOST_ZOOM = 5;

export const clamp = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), most);

/** What lies under `point` stays there. */
export function zoomAt(point: Point, zoom: number, from: ZoomView): ZoomView {
  const by = zoom / from.zoom;
  return { x: point.x - (point.x - from.x) * by, y: point.y - (point.y - from.y) * by, zoom };
}

/**
 * The nearest view that leaves nothing empty beside the picture. Where that is smaller than the
 * frame, it lies in the middle. `picture` is its size at zoom 1.
 */
export function keepInside(view: ZoomView, picture: Size, frame: Size): ZoomView {
  const zoom = clamp(view.zoom, 1, MOST_ZOOM);
  const x = Math.max(0, (picture.width * zoom - frame.width) / 2);
  const y = Math.max(0, (picture.height * zoom - frame.height) / 2);
  return { x: clamp(view.x, -x, x), y: clamp(view.y, -y, y), zoom };
}

/** The part of a picture that is in the frame, in its own pixels. Each is shown `scale` times as large. */
export function partInside(frame: Size, { x, y }: Point, scale: number, picture: Size) {
  const [width, height] = [frame.width / scale, frame.height / scale];
  return {
    left: (picture.width - width) / 2 - x / scale,
    top: (picture.height - height) / 2 - y / scale,
    width,
    height,
  };
}

/** The middle of all fingers, and how far apart they are. */
export function handOf(fingers: Point[]) {
  const x = fingers.reduce((sum, finger) => sum + finger.x, 0) / fingers.length;
  const y = fingers.reduce((sum, finger) => sum + finger.y, 0) / fingers.length;
  return { x, y, spread: Math.hypot(...fingers.flatMap((finger) => [finger.x - x, finger.y - y])) };
}

/** Pinching on a touchpad comes as a wheel with Ctrl held, in much smaller steps. */
export const wheelZoom = (
  { deltaY, ctrlKey }: WheelEvent,
  speed: { wheel: number; pinch: number },
) => Math.exp(-deltaY * (ctrlKey ? speed.pinch : speed.wheel));
