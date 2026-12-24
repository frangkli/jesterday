import { ComposerDialog } from "#/features/composer/composer-dialog.tsx";
import { DraftsDialog } from "#/features/composer/drafts-dialog.tsx";
import { draftsAlone } from "#/features/composer/open-drafts.ts";
import { AltCard } from "#/features/feed/alt-card.tsx";
import { PostMenus } from "#/features/feed/post-menus.tsx";
import { ListDialogs } from "#/features/lists/list-dialogs.tsx";
import { HoverCardHost } from "#/features/people/hover-card.tsx";
import { PersonMenus } from "#/features/people/person-menus.tsx";
import { ProfileEditor } from "#/features/people/profile-editor.tsx";
import { ProfilePhotoViewer } from "#/features/people/profile-photo-viewer.tsx";
import { ReplyDialog } from "#/features/post/reply-dialog.tsx";
import { ReportDialog } from "#/features/report/report-dialog.tsx";
import { AskHost } from "#/ui/dialog.tsx";
import { Toaster } from "#/ui/toaster.tsx";
import { TooltipHost } from "#/ui/tooltip-host.tsx";

import { AccountMenu } from "./account-menu.tsx";
import { KeptWords } from "./kept-words.tsx";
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
      <PersonMenus />
      <ProfilePhotoViewer />
      <ProfileEditor />
      <ListDialogs />
      <ReportDialog />
      <AltCard />
      <AskHost />
      <AccountMenu />
      <HoverCardHost />
      <TooltipHost />
      <ShortcutsDialog />
      <ComposerDialog />
      <ReplyDialog />
      <DraftsDialog handle={draftsAlone} />
      <SkipDialog />
      <KeptWords />
      <Toaster />
    </>
  );
}
