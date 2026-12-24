import type { Media } from "#/shared/contract.ts";

import { api } from "../api.ts";

/** The part of a picture to keep, in its own pixels. */
export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}

const QUALITY = 0.86;

/** Safari can't write WebP and gives a PNG instead, which is far too big for a photo. */
async function toFile(canvas: OffscreenCanvas) {
  const file = await canvas.convertToBlob({ type: "image/webp", quality: QUALITY });
  return file.type === "image/webp"
    ? file
    : canvas.convertToBlob({ type: "image/jpeg", quality: QUALITY });
}

/** Cuts a piece out of a picture. Nothing the camera wrote into it, such as the place, comes along. */
export async function cutOut(
  picture: ImageBitmap,
  frame: Frame,
  size: { width: number; height: number },
) {
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can’t draw");
  context.imageSmoothingQuality = "high";
  // A see-through picture would turn black as a JPEG.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size.width, size.height);
  const { left, top, width, height } = frame;
  context.drawImage(picture, left, top, width, height, 0, 0, size.width, size.height);
  return toFile(canvas);
}

/** Sends a finished picture to where files are kept, for a post or a profile to use. */
export async function uploadPhoto(
  file: Blob,
  size: { width: number; height: number },
): Promise<Media> {
  const { media, put } = await api.media.start({
    kind: "image",
    type: file.type,
    bytes: file.size,
    ...size,
  });
  const answer = await fetch(put, {
    method: "PUT",
    headers: { "content-type": file.type },
    body: file,
  });
  if (!answer.ok) throw new Error(`The upload got ${answer.status}`);
  return media;
}
