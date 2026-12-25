import { Dialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";
import { useIsPhone } from "#/lib/use-media.ts";
import { useVisibleArea } from "#/lib/use-visible-area.ts";
import { IconButton } from "#/ui/button.tsx";
import { backdropClass, dialogClass } from "#/ui/dialog.tsx";
import { CloseIcon } from "#/ui/icons.tsx";
import { DialogSurface } from "#/ui/surface.tsx";

interface WritingDialogProps {
  open: boolean;
  /** Asked for. Whether it closes is up to `open`. */
  onClose: () => void;
  title: string;
  /** Beside the title. */
  action?: ReactNode;
  /** Where the keyboard goes afterwards. Left out, it goes back to where it was. */
  returnTo?: () => HTMLElement | null;
  children: ReactNode;
}

/** Room to write something over the page you are on. A phone gives it the whole screen. */
export function WritingDialog({
  open,
  onClose,
  title,
  action,
  returnTo,
  children,
}: WritingDialogProps) {
  const isPhone = useIsPhone();
  const visible = useVisibleArea();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (next) return;
        details.cancel();
        onClose();
      }}
    >
      {isPhone ? (
        <Dialog.Portal>
          <Dialog.Popup
            finalFocus={returnTo}
            style={visible}
            // A whole page, so it is never see-through. It goes on below the screen, where the
            // keyboard was, so nothing shows through there on the way out.
            className="dialog sheet fixed inset-x-0 z-30 flex flex-col bg-page shadow-[0_-1px_0_var(--line)] outline-none [--sheet-away:100lvh] after:absolute after:inset-x-0 after:top-full after:h-dvh after:bg-page"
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
                <span className="absolute right-1.5">{action}</span>
              </div>
            </div>
            <DialogSurface>{children}</DialogSurface>
          </Dialog.Popup>
        </Dialog.Portal>
      ) : (
        <Dialog.Portal>
          <Dialog.Backdrop className={backdropClass} />
          {/* Opens exactly over the composer in the feed, on the same text edges. */}
          <Dialog.Viewport className="fixed inset-0 z-30 overflow-y-auto pt-17 pb-6">
            <div className="page-grid">
              <Dialog.Popup finalFocus={returnTo} className={cn(dialogClass, "tablet:col-start-2")}>
                <div className="flex h-12 items-center pr-1.5 pl-4">
                  <Dialog.Title className="mr-auto text-14 font-medium text-ink-2">
                    {title}
                  </Dialog.Title>
                  {action}
                  <Dialog.Close
                    render={
                      <IconButton label="Close">
                        <CloseIcon />
                      </IconButton>
                    }
                  />
                </div>
                <DialogSurface>{children}</DialogSurface>
              </Dialog.Popup>
            </div>
          </Dialog.Viewport>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
