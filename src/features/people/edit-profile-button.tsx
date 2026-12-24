import { Dialog } from "@base-ui/react/dialog";

import { Button } from "#/ui/button.tsx";
import { createDialog } from "#/ui/dialog-handle.ts";

/** What is in it is in profile-editor.tsx. */
export const profileEditor = createDialog<true>();

export const EditProfileButton = () => (
  <Dialog.Trigger handle={profileEditor} payload render={<Button size={32}>Edit profile</Button>} />
);
