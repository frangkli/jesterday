import { toast } from "#/ui/toast.ts";

/** Copies the whole address of one of our pages, and says so. */
export async function copyLink(path: string) {
  try {
    await navigator.clipboard.writeText(new URL(path, location.origin).href);
    toast("Link copied");
  } catch {
    toast("The link didn’t get copied", undefined, "note");
  }
}
