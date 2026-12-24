import { Dialog } from "@base-ui/react/dialog";

/**
 * Like `createMenu`: buttons anywhere open one dialog, with what they give it. The dialog itself is a
 * `SharedDialog` from shared-dialog.tsx, which the page doesn’t wait for.
 */
export const createDialog = Dialog.createHandle;
export type DialogHandle<Payload> = Dialog.Handle<Payload>;
