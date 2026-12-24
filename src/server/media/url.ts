/** Where the browser finds a stored file. Sample photos and GIFs from elsewhere are whole addresses. */
export function mediaUrl(key: string): string;
export function mediaUrl(key: string | null): string | null;
export function mediaUrl(key: string | null) {
  if (key === null) return null;
  return /^https?:\/\//.test(key) ? key : `/media/${key}`;
}
