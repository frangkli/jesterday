import { cutOut, uploadPhoto } from "#/lib/media/crop.ts";

/** Twice the largest size a profile shows, for sharp screens. */
const SIZE = 400;

/** Sends the middle of a photo on its way. The editor of a profile can choose another part. */
export async function uploadAvatar(file: Blob): Promise<string> {
  const photo = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(photo.width, photo.height);
  const middle = {
    left: (photo.width - side) / 2,
    top: (photo.height - side) / 2,
    width: side,
    height: side,
  };
  const size = { width: Math.min(SIZE, side), height: Math.min(SIZE, side) };
  const { id } = await uploadPhoto(await cutOut(photo, middle, size), size);
  return id;
}
