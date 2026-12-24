/** Who sent this request: one of our user ids, or null when signed out or without a finished profile. */
export function viewerOf(_headers: Headers): Promise<string | null> {
  return Promise.resolve(null);
}
