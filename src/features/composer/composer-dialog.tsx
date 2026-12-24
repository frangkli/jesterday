import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useEffect, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { useSaveDraft } from "#/lib/drafts.ts";
import { useMe } from "#/lib/me.ts";
import { useIsPhone } from "#/lib/use-media.ts";
import { useCompose } from "#/state/compose.tsx";
import {
  forgetDraft,
  hasChanges,
  readDraft,
  restoreDrafts,
  sendOff,
  useDraft,
} from "#/state/draft.ts";
import { useLayer } from "#/state/layers.ts";
import { Button } from "#/ui/button.tsx";
import { backdropClass, dialogClass } from "#/ui/dialog.tsx";

import { Composer } from "./composer.tsx";
import { DraftsDialog } from "./drafts-dialog.tsx";
import { draftsAlone, draftsInComposer, useOpenDrafts } from "./open-drafts.ts";
import { WritingDialog } from "./writing-dialog.tsx";

export function ComposerDialog() {
  const isPhone = useIsPhone();
  const { isOpen, setOpen, takePrevious } = useCompose();
  const openDrafts = useOpenDrafts();
  const [isAsking, setAsking] = useState(false);
  const { quote } = useDraft();
  const personId = useMe().person?.id;

  useEffect(() => {
    if (personId) void restoreDrafts(personId);
  }, [personId]);

  const close = () => {
    if (hasChanges(readDraft())) setAsking(true);
    else {
      // Nothing to keep, or nothing that the account's drafts don't have already.
      forgetDraft(sendOff().id);
      setOpen(false);
    }
  };
  // While it asks, the question is the layer that Back closes, and then this one is again.
  useLayer(isOpen && !isAsking, close);

  return (
    <WritingDialog
      open={isOpen}
      onClose={close}
      title={quote ? "Quote" : "New post"}
      returnTo={takePrevious}
      action={
        <Button variant="quiet" size={32} onClick={openDrafts} className="px-2.5">
          Drafts
        </Button>
      }
    >
      <Composer
        place={isPhone ? "screen" : "dialog"}
        autoFocus
        // On its way out it keeps showing what was just posted, not the empty draft after it.
        paused={!isOpen}
        onPosted={() => setOpen(false)}
      />
      <DraftsDialog handle={draftsInComposer} />
      <KeepOrDiscard open={isAsking} onOpenChange={setAsking} onLeave={() => setOpen(false)} />
    </WritingDialog>
  );
}

interface KeepOrDiscardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeave: () => void;
}

/** Asked when closing would leave something unfinished. */
function KeepOrDiscard({ open, onOpenChange, onLeave }: KeepOrDiscardProps) {
  const saveDraft = useSaveDraft();
  const save = useRef<HTMLButtonElement>(null);
  const { account } = useDraft();
  useLayer(open, () => onOpenChange(false));
  const answer = (act: () => void) => {
    act();
    onOpenChange(false);
    onLeave();
  };
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className={backdropClass} />
        <AlertDialog.Viewport className="fixed inset-0 z-30 grid place-items-center p-4">
          <AlertDialog.Popup initialFocus={save} className={cn(dialogClass, "w-full max-w-92 p-5")}>
            <AlertDialog.Title className="text-16 font-strong">
              {account ? "Keep your changes?" : "Keep this as a draft?"}
            </AlertDialog.Title>
            <AlertDialog.Description className="mt-1.5 text-14 text-pretty text-ink-2">
              {account
                ? "The draft in your account is still the way it was."
                : "It waits in your account, so you can finish it on any device."}
            </AlertDialog.Description>
            <div className="mt-5 flex gap-2 max-tablet:flex-col-reverse max-tablet:*:h-11">
              <Button
                variant="quiet"
                onClick={() => answer(() => forgetDraft(sendOff().id))}
                className="mr-auto text-liked hover:bg-liked-fill hover:text-liked max-tablet:mr-0 tablet:-ml-3.5"
              >
                {account ? "Discard changes" : "Discard"}
              </Button>
              <AlertDialog.Close render={<Button variant="outline">Keep writing</Button>} />
              <Button
                ref={save}
                variant="solid"
                onClick={() => answer(() => saveDraft(() => draftsAlone.openWithPayload(true)))}
              >
                Save
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
