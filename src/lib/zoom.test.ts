import { expect, test } from "vite-plus/test";

import {
  handOf,
  keepInside,
  MOST_ZOOM,
  partInside,
  type Point,
  type ZoomView,
  zoomAt,
} from "./zoom.ts";

const frame = { width: 300, height: 200 };
const picture = { width: 400, height: 200 };
const start: ZoomView = { x: 0, y: 0, zoom: 1 };

/** Which spot of the picture is at this place in the frame. */
const under = ({ x, y }: Point, view: ZoomView) => ({
  x: (x - view.x) / view.zoom,
  y: (y - view.y) / view.zoom,
});

test("what is under the finger stays there, whatever was done before", () => {
  const point = { x: 90, y: -40 };
  let view = start;
  for (const zoom of [2, 5, 3.3, 1]) {
    const before = under(point, view);
    view = zoomAt(point, zoom, view);
    expect(view.zoom).toBe(zoom);
    expect(under(point, view).x).toBeCloseTo(before.x);
    expect(under(point, view).y).toBeCloseTo(before.y);
  }
  expect(view.x).toBeCloseTo(0);
});

test("a picture can’t be pulled further than its edges, or zoomed without end", () => {
  // At twice its size it is 800 by 400, so there are 250 and 100 to go on every side.
  expect(keepInside({ x: 900, y: -900, zoom: 2 }, picture, frame)).toEqual({
    x: 250,
    y: -100,
    zoom: 2,
  });
  expect(keepInside({ x: -30, y: 20, zoom: 2 }, picture, frame)).toEqual({
    x: -30,
    y: 20,
    zoom: 2,
  });
  expect(keepInside({ ...start, zoom: 9 }, picture, frame).zoom).toBe(MOST_ZOOM);
  expect(keepInside({ x: 70, y: 70, zoom: 0.5 }, picture, frame)).toEqual({ x: 50, y: 0, zoom: 1 });
  // One that is smaller than the frame lies in the middle of it.
  const small = keepInside({ x: 70, y: 70, zoom: 1 }, { width: 100, height: 100 }, frame);
  expect(small).toEqual(start);
});

test("the part that is kept is the one in the frame, in the pixels of the picture", () => {
  // It is shown at half its size, so the frame holds 600 by 400 of its pixels.
  const large = { width: 800, height: 400 };
  expect(partInside(frame, start, 0.5, large)).toEqual({
    left: 100,
    top: 0,
    width: 600,
    height: 400,
  });
  // Pulled to the right until its left edge is there.
  expect(partInside(frame, { x: 50, y: 0 }, 0.5, large).left).toBe(0);
  // Its lower right corner, three times as large.
  const corner = keepInside({ x: -999, y: -999, zoom: 3 }, picture, frame);
  const part = partInside(frame, corner, 0.5 * corner.zoom, large);
  expect(part.width).toBeCloseTo(200);
  expect(part.left + part.width).toBeCloseTo(800);
  expect(part.top + part.height).toBeCloseTo(400);
});

test("fingers are where their middle is, and twice as far apart is twice as much", () => {
  const near = handOf([
    { x: 0, y: 10 },
    { x: 20, y: 10 },
  ]);
  const far = handOf([
    { x: -10, y: 10 },
    { x: 30, y: 10 },
  ]);
  expect(near).toMatchObject({ x: 10, y: 10 });
  expect(far.spread / near.spread).toBeCloseTo(2);
  expect(handOf([{ x: 7, y: 9 }])).toEqual({ x: 7, y: 9, spread: 0 });
});
