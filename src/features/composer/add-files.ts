import { readFile, startUpload } from "#/lib/media/uploads.ts";
import { toast } from "#/lib/toast.ts";
import type { Media } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { LIMITS } from "#/shared/limits.ts";
import type { Attachment } from "#/state/draft.ts";

const MB = 1024 * 1024;
const RULE = `There is room for ${LIMITS.mediaPerPart} photos, one GIF or one video`;

/** Up to twenty photos, or one GIF, or one video. The first one decides. */
function whatFits<File extends { shown: Media }>(files: File[], media: Attachment[]) {
  const kind = media[0]?.shown.kind ?? files[0]?.shown.kind;
  if (kind !== "image") return media.length > 0 ? [] : files.slice(0, 1);
  return files
    .filter(({ shown }) => shown.kind === "image")
    .slice(0, LIMITS.mediaPerPart - media.length);
}

interface FilesPlace {
  /** What is there. Asked for once the files are open, because others can have come in between. */
  read: () => Attachment[];
  set: (media: Attachment[]) => void;
  onChange: (key: string, changes: Partial<Attachment>) => void;
}

/**
 * Opens files that someone chose, pasted or dropped, and starts sending the ones that fit beside what is
 * there. Says so when one was left out.
 */
export async function addFiles(files: File[], { read, set, onChange }: FilesPlace) {
  if (files.length === 0) return;
  const looked = await Promise.allSettled(
    files.map(async (file) => ({ file, shown: await readFile(file) })),
  );
  const opened = looked.flatMap((one) => (one.status === "fulfilled" ? [one.value] : []));
  const small = opened.filter(
    ({ file, shown }) => shown.kind !== "gif" || file.size <= LIMITS.gifBytes,
  );
  const media = read();
  const fitting = whatFits(small, media).map(({ file, shown }) => ({ key: newId(), file, shown }));
  set([...media, ...fitting.map(({ key, shown }) => ({ key, shown, saved: null, alt: "" }))]);
  for (const { key, file, shown } of fitting) startUpload(key, file, shown, onChange);

  const unopened = files.length - opened.length;
  const isCut = fitting.some(({ shown }) => (shown.seconds ?? 0) > LIMITS.videoSeconds);
  const notes = [
    fitting.length < small.length && RULE,
    small.length < opened.length && `A GIF can be up to ${LIMITS.gifBytes / MB} MB`,
    unopened > 0 && `${unopened} ${unopened === 1 ? "file" : "files"} couldn’t be opened`,
    isCut && `Only the first ${LIMITS.videoSeconds} seconds of the video will be posted`,
  ].filter(Boolean);
  if (notes.length > 0) toast(notes.join(". "), undefined, "note");
}
