/** The larger copy fills a big screen. The smaller one is for feeds. */
const LARGE = 2048;
const SMALL = 680;
const STILL = 1280;

interface Pictures {
  large: Blob;
  small: Blob;
  width: number;
  height: number;
  /** The average, shown while the picture loads. */
  color: string;
}

/**
 * Draws a photo again, upright and smaller. What a camera wrote in the file, such as the place, does
 * not come along. Throws when the browser can't read it.
 */
export async function preparePhoto(file: Blob): Promise<Pictures> {
  const photo = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const large = draw(photo, photo, LARGE);
    return {
      large: await encode(large, file.type),
      small: await encode(draw(large, large, SMALL), file.type),
      width: large.width,
      height: large.height,
      color: averageColor(large),
    };
  } finally {
    photo.close();
  }
}

/** A picture from a video, to show until it plays. The very start of one is often black. */
export async function readVideo(file: Blob) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const loaded = next(video, "loadeddata");
    video.src = url;
    await loaded;
    const { videoWidth: width, videoHeight: height, duration } = video;
    // A recording from a browser doesn't say how long it is.
    const seconds = Number.isFinite(duration) ? duration : null;
    const found = next(video, "seeked");
    video.currentTime = Math.min(1, duration / 2);
    await found;
    const still = draw(video, { width, height }, STILL);
    return {
      still: await toBlob(still, "image/jpeg", 0.82),
      color: averageColor(still),
      width,
      height,
      seconds,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

const PATIENCE_MS = 15_000;

const next = (video: HTMLVideoElement, event: string) =>
  new Promise<void>((resolve, reject) => {
    video.addEventListener(event, () => resolve(), { once: true });
    video.addEventListener("error", () => reject(new Error("Can’t play it")), { once: true });
    setTimeout(() => reject(new Error("Reading it took too long")), PATIENCE_MS);
  });

function draw(
  source: CanvasImageSource,
  { width, height }: { width: number; height: number },
  longest: number,
) {
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** WebP, or what Safari can write: it answers with a PNG, which is only worth it when it's see-through. */
async function encode(canvas: HTMLCanvasElement, from: string) {
  const webp = await toBlob(canvas, "image/webp", 0.82);
  if (webp.type === "image/webp" || (from !== "image/jpeg" && isSeeThrough(canvas))) return webp;
  return toBlob(canvas, "image/jpeg", 0.85);
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Can’t write the picture"))),
      type,
      quality,
    );
  });

/** A few pixels that stand for the whole. */
function sample(canvas: HTMLCanvasElement, size: number) {
  const tiny = document.createElement("canvas");
  tiny.width = size;
  tiny.height = size;
  const context = tiny.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, size, size);
  return context.getImageData(0, 0, size, size).data;
}

const isSeeThrough = (canvas: HTMLCanvasElement) =>
  sample(canvas, 64).some((value, index) => index % 4 === 3 && value < 255);

function averageColor(canvas: HTMLCanvasElement) {
  const pixels = sample(canvas, 16);
  const average = (channel: number) => {
    const values = pixels.filter((_, index) => index % 4 === channel);
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  };
  return `#${[0, 1, 2].map((channel) => average(channel).toString(16).padStart(2, "0")).join("")}`;
}
