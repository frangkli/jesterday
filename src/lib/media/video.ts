import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  canEncodeAudio,
  canEncodeVideo,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
} from "mediabunny";

import { LIMITS } from "#/shared/limits.ts";

const LONGEST = 1280;
/** Encoders want even numbers. */
const even = (length: number) => Math.floor(Math.min(length, LONGEST) / 2) * 2;

/**
 * Turns a video into one that plays everywhere: MP4, no larger than it has to be, and without what
 * the camera wrote in it, such as the place. Longer ones are cut off at the end.
 */
export async function convertVideo(
  file: Blob,
  { signal, onProgress }: { signal: AbortSignal; onProgress: (share: number) => void },
): Promise<Blob> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error("No video in it");
  const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
  const [canWriteVideo, canWriteAac] = await Promise.all([
    canEncodeVideo("avc"),
    canEncodeAudio("aac"),
  ]);
  const target = new BufferTarget();
  const conversion = await Conversion.init({
    input,
    output: new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target }),
    tracks: "primary",
    // Without an encoder, one that is in the right form already is copied as it is.
    video: canWriteVideo
      ? {
          codec: "avc",
          frameRate: 30,
          quality: new Quality("medium"),
          ...(width >= height ? { width: even(width) } : { height: even(height) }),
        }
      : { codec: "avc" },
    // Phones record AAC, which is copied as it is. Not every browser could write it again.
    audio: async (sound) => ({
      codec: canWriteAac || (await sound.getCodec()) === "aac" ? "aac" : "opus",
    }),
    trim: { start: 0, end: LIMITS.videoSeconds },
    tags: {},
  });
  if (!conversion.isValid) throw new Error("This browser can’t convert it");
  conversion.onProgress = onProgress;
  signal.addEventListener("abort", () => void conversion.cancel(), { once: true });
  await conversion.execute();
  return new Blob([target.buffer!], { type: "video/mp4" });
}
