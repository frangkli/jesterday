import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { useState } from "react";

import { cn } from "#/lib/cn.ts";
import { useSaveDraft } from "#/lib/drafts.ts";
import { useIsPhone } from "#/lib/use-media.ts";
import { useVisibleArea } from "#/lib/use-visible-area.ts";
import { useCompose } from "#/state/compose.tsx";
import { forgetDraft, hasChanges, readDraft, sendOff, useDraft } from "#/state/draft.ts";
import { useLayer } from "#/state/layers.ts";
import { Button, IconButton } from "#/ui/button.tsx";
import { backdropClass, dialogClass } from "#/ui/dialog.tsx";
import { CloseIcon } from "#/ui/icons.tsx";
import { DialogSurface } from "#/ui/surface.tsx";

import { Composer } from "./composer.tsx";
import { DraftsDialog } from "./drafts-dialog.tsx";
import { draftsInComposer, useOpenDrafts } from "./open-drafts.ts";

export function ComposerDialog() {
  const isPhone = useIsPhone();
  const visible = useVisibleArea();
  const { isOpen, setOpen, takePrevious } = useCompose();
  const openDrafts = useOpenDrafts();
  const [isAsking, setAsking] = useState(false);
  const { quote } = useDraft();
  const title = quote ? "Quote" : "New post";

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

  const drafts = (
    <Button variant="quiet" size={32} onClick={openDrafts} className="px-2.5">
      Drafts
    </Button>
  );
  const contents = (
    <DialogSurface>
      <Composer
        place={isPhone ? "screen" : "dialog"}
        autoFocus
        // On its way out it keeps showing what was just posted, not the empty draft after it.
        paused={!isOpen}
        onPosted={() => setOpen(false)}
      />
      <DraftsDialog handle={draftsInComposer} />
      <KeepOrDiscard
        open={isAsking}
        onOpenChange={setAsking}
        onLeave={() => setOpen(false)}
        onView={openDrafts}
      />
    </DialogSurface>
  );

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(next, details) => {
        if (next) return;
        details.cancel();
        close();
      }}
    >
      {isPhone ? (
        <Dialog.Portal>
          <Dialog.Popup
            finalFocus={takePrevious}
            style={visible}
            // A whole page, so it is never see-through. It goes on below the screen, where the
            // keyboard was, so nothing shows through there on the way out.
            className="sheet fixed inset-x-0 z-30 flex flex-col bg-page shadow-[0_-1px_0_var(--line)] outline-none [--sheet-away:100lvh] after:absolute after:inset-x-0 after:top-full after:h-dvh after:bg-page"
          >
            <div className="shrink-0 pt-[env(safe-area-inset-top)]">
              <div className="relative flex h-13 items-center justify-center">
                <Dialog.Title className="text-15 font-medium">{title}</Dialog.Title>
                <Dialog.Close
                  render={
                    <IconButton label="Close" className="absolute! left-[-0.75px] size-11!">
                      <CloseIcon />
                    </IconButton>
                  }
                />
                <span className="absolute right-1.5">{drafts}</span>
              </div>
            </div>
            {contents}
          </Dialog.Popup>
        </Dialog.Portal>
      ) : (
        <Dialog.Portal>
          <Dialog.Backdrop className={backdropClass} />
          {/* Opens exactly over the composer in the feed, on the same text edges. */}
          <Dialog.Viewport className="fixed inset-0 z-30 overflow-y-auto pt-17 pb-6">
            <div className="page-grid">
              <Dialog.Popup
                finalFocus={takePrevious}
                className={cn(dialogClass, "tablet:col-start-2")}
              >
                <div className="flex h-12 items-center pr-1.5 pl-4">
                  <Dialog.Title className="mr-auto text-14 font-medium text-ink-2">
                    {title}
                  </Dialog.Title>
                  {drafts}
                  <Dialog.Close
                    render={
                      <IconButton label="Close">
                        <CloseIcon />
                      </IconButton>
                    }
                  />
                </div>
                {contents}
              </Dialog.Popup>
            </div>
          </Dialog.Viewport>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}

interface KeepOrDiscardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeave: () => void;
  /** Leads to the drafts, once this is one of them. */
  onView: () => void;
}

/** Asked when closing would leave something unfinished. */
function KeepOrDiscard({ open, onOpenChange, onLeave, onView }: KeepOrDiscardProps) {
  const saveDraft = useSaveDraft();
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
          <AlertDialog.Popup className={cn(dialogClass, "w-full max-w-92 p-5")}>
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
              <Button variant="solid" onClick={() => answer(() => saveDraft(onView))}>
                Save
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
