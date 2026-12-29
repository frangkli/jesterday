import { AltCard } from "#/features/feed/alt-card.tsx";
import { PostMenus } from "#/features/feed/post-menus.tsx";
import { HoverCardHost } from "#/features/people/hover-card.tsx";
import { PersonMenus } from "#/features/people/person-menus.tsx";
import { ProfilePhotoViewer } from "#/features/people/profile-photo-viewer.tsx";
import { OrderMenu } from "#/features/post/order-menu.tsx";
import { useCompose } from "#/state/compose.tsx";
import { Toaster } from "#/ui/toaster.tsx";
import { TooltipHost } from "#/ui/tooltip-host.tsx";

import { ShortcutsDialog } from "./shortcuts-dialog.tsx";

/**
 * Everything that opens over a page. There is one of each, and the buttons that open them are
 * elsewhere. None of it is in the first HTML, so it comes in a file of its own, right after. What
 * only someone with an account can open is in member-overlays.tsx.
 */
export default function Overlays() {
  const { isOpen } = useCompose();
  return (
    <>
      <PostMenus />
      <PersonMenus />
      <OrderMenu />
      <ProfilePhotoViewer />
      <AltCard />
      <HoverCardHost />
      <TooltipHost />
      <ShortcutsDialog />
      <Toaster isRaised={isOpen} />
    </>
  );
}
