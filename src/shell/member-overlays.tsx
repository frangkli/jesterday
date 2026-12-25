import { useEffect } from "react";

import { ComposerDialog } from "#/features/composer/composer-dialog.tsx";
import { DraftsDialog } from "#/features/composer/drafts-dialog.tsx";
import { draftsAlone } from "#/features/composer/open-drafts.ts";
import { RepostDay } from "#/features/feed/post-menus.tsx";
import { ListDialogs } from "#/features/lists/list-dialogs.tsx";
import { ProfileEditor } from "#/features/people/profile-editor.tsx";
import { ReplyBox } from "#/features/post/reply-box-later.ts";
import { ReplyDialog } from "#/features/post/reply-dialog.tsx";
import { ReportDialog } from "#/features/report/report-dialog.tsx";
import { AskHost } from "#/ui/dialog.tsx";

import { AccountMenu } from "./account-menu.tsx";
import { KeptWords } from "./kept-words.tsx";
import { SkipDialog } from "./skip-time.tsx";

/** What opens over a page for someone who is signed in. Readers do without, and it is a lot. */
export default function MemberOverlays() {
  // Most of what these need is here now, and whoever opens them shouldn't have to wait for the rest.
  useEffect(() => {
    void ReplyBox.preload?.();
    void RepostDay.preload?.();
  }, []);
  return (
    <>
      <ProfileEditor />
      <ListDialogs />
      <ReportDialog />
      <AskHost />
      <AccountMenu />
      <ComposerDialog />
      <ReplyDialog />
      <DraftsDialog handle={draftsAlone} />
      <SkipDialog />
      <KeptWords />
    </>
  );
}
