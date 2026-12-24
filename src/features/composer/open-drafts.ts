import { useCompose } from "#/state/compose.tsx";
import { createDialog } from "#/ui/dialog-handle.ts";

/** The same list in two places: on its own, and over the composer that it was opened from. */
export const draftsAlone = createDialog<true>();
export const draftsInComposer = createDialog<true>();

export function useOpenDrafts() {
  const { isOpen } = useCompose();
  return () => (isOpen ? draftsInComposer : draftsAlone).openWithPayload(true);
}
