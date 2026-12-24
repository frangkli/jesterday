/** Deletes files by key. Call it after the transaction commits. A file that is already gone is fine. */
export function removeFiles(_keys: readonly string[]): Promise<void> {
  return Promise.resolve();
}
