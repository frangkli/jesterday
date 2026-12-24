import { PostMenus } from "#/features/feed/post-menus.tsx";
import { HoverCardHost } from "#/features/people/hover-card.tsx";
import { Toaster } from "#/ui/toaster.tsx";
import { TooltipHost } from "#/ui/tooltip-host.tsx";

import { AccountMenu } from "./account-menu.tsx";
import { ShortcutsDialog } from "./shortcuts-dialog.tsx";
import { SkipDialog } from "./skip-time.tsx";

/**
 * Everything that opens over a page. There is one of each, and the buttons that open them are
 * elsewhere. None of it is in the first HTML, so it comes in a file of its own, right after.
 */
export default function Overlays() {
  return (
    <>
      <PostMenus />
      <AccountMenu />
      <HoverCardHost />
      <TooltipHost />
      <ShortcutsDialog />
      <SkipDialog />
      <Toaster />
    </>
  );
}
