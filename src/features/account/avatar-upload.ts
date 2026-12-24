import { api } from "#/lib/api.ts";

/** Twice the largest size a profile shows, for sharp screens. */
const SIZE = 512;

/** Cuts the middle out of a photo and sends it on its way. Returns the id of the upload. */
export async function uploadAvatar(file: Blob): Promise<string> {
  const photo = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(photo.width, photo.height);
  const size = Math.min(SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  // JPEG has nothing to see through.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  const [left, top] = [(photo.width - side) / 2, (photo.height - side) / 2];
  context.drawImage(photo, left, top, side, side, 0, 0, size, size);
  photo.close();
  // Drawn again, so what the camera wrote in the file, such as the place, doesn't come along.
  const small = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Can’t write the picture"))),
      "image/jpeg",
      0.88,
    );
  });
  const { media, put } = await api.media.start({
    kind: "image",
    type: small.type,
    bytes: small.size,
    width: size,
    height: size,
  });
  const answer = await fetch(put, {
    method: "PUT",
    headers: { "content-type": small.type },
    body: small,
  });
  if (!answer.ok) throw new Error(`The upload got ${answer.status}`);
  return media.id;
}
