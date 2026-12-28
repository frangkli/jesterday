import { expect, test, vi } from "vite-plus/test";

import { startUpload } from "#/lib/media/uploads.ts";
import { toast } from "#/lib/toast.ts";
import { LIMITS } from "#/shared/limits.ts";
import type { Attachment } from "#/state/draft.ts";

import { addFiles } from "./add-files.ts";

vi.mock("#/lib/toast.ts", () => ({ toast: vi.fn<typeof toast>() }));
vi.mock("#/lib/media/uploads.ts", () => ({
  readFile: async () => ({ kind: "image" }),
  startUpload: vi.fn<typeof startUpload>(),
}));

test("photos added while others are still being opened count as well", async () => {
  let media: Attachment[] = [];
  const place = {
    read: () => media,
    set: (next: Attachment[]) => {
      media = next;
    },
    onChange: () => {},
  };
  const photos = Array.from({ length: LIMITS.mediaPerPart - 1 }, () => new File([], "a.jpg"));
  await Promise.all([addFiles(photos, place), addFiles(photos, place)]);
  expect(media).toHaveLength(LIMITS.mediaPerPart);
  expect(startUpload).toHaveBeenCalledTimes(LIMITS.mediaPerPart);
  expect(toast).toHaveBeenCalledOnce();
});
