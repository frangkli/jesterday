import { toast } from "#/ui/toast.ts";

async function copy(text: string, done: string, failed: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast(failed, undefined, "note");
  }
}

/** Copies the whole address of one of our pages, and says so. */
export const copyLink = (path: string) =>
  copy(new URL(path, location.origin).href, "Link copied", "The link didn’t get copied");

export const copyWords = (words: string) =>
  copy(words, "Copied", "That didn’t get copied. Select it to copy it yourself.");
