import { useEffect, useState } from "react";

import { scaled } from "#/lib/use-media.ts";
import type { Media } from "#/shared/contract.ts";

import type { Box } from "./lightbox.tsx";

/** How wide the post beside the photo is, where there is room for one. */
export const POST_WIDTH = 376;

/** What there is for the photos, beside the post or without it. */
export interface Room {
  width: number;
  height: number;
  size: "narrow" | "medium" | "wide";
}

function measure(): Room {
  const size = innerWidth < scaled(720) ? "narrow" : innerWidth < scaled(1096) ? "medium" : "wide";
  return {
    width: innerWidth - (size === "wide" ? scaled(POST_WIDTH) : 0),
    height: innerHeight,
    size,
  };
}

export function useRoom() {
  const [room, setRoom] = useState(measure);
  useEffect(() => {
    const onResize = () => setRoom(measure());
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);
  return room;
}

/** The largest the photo can be here without cropping it. */
export function fitPhoto({ width, height }: Media, room: Room): Box {
  const maxWidth = room.width - (room.size === "narrow" ? 0 : 152);
  // Leaves room for whose it is, at the bottom.
  const maxHeight = room.height - (room.size === "wide" ? 96 : 144);
  const scale = Math.min(maxWidth / width, maxHeight / height, 1);
  const size = { width: Math.round(width * scale), height: Math.round(height * scale) };
  return {
    ...size,
    left: Math.round((room.width - size.width) / 2),
    top: Math.round((room.height - size.height) / 2),
  };
}
