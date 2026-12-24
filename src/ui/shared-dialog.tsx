import { Dialog } from "@base-ui/react/dialog";
import { createContext, type ReactNode, use, useEffect, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { isTouch, useIsPhone } from "#/lib/use-media.ts";
import { useVisibleArea } from "#/lib/use-visible-area.ts";
import { useLayer } from "#/state/layers.ts";

import { IconButton } from "./button.tsx";
import { backdropClass, Confirm, dialogClass } from "./dialog.tsx";
import { CloseIcon } from "./icons.tsx";
import { DialogSurface } from "./surface.tsx";

/** Like `createMenu`: buttons anywhere open one dialog, with what they give it. */
export const createDialog = Dialog.createHandle;

interface SharedDialogProps<Payload> {
  handle: Dialog.Handle<Payload>;
  title: string | ((payload: Payload) => string);
  /** Called with what it was opened with, and how to close it. */
  children: (payload: Payload, close: () => void) => ReactNode;
  className?: string;
}

/** Asked before closing. A ref, because the answer changes with every letter someone types. */
const Unsaved = createContext<{ current: boolean }>({ current: false });

/** For what is in a dialog: true while closing it would lose something. */
export function useUnsaved(isUnsaved: boolean) {
  const unsaved = use(Unsaved);
  useEffect(() => {
    unsaved.current = isUnsaved;
    return () => {
      unsaved.current = false;
    };
  }, [unsaved, isUnsaved]);
}

/** A title, a way out and what it is about. On a phone it comes up from the bottom. */
export function SharedDialog<Payload>({
  handle,
  title,
  children,
  className,
}: SharedDialogProps<Payload>) {
  const isPhone = useIsPhone();
  const visible = useVisibleArea();
  const [isOpen, setOpen] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  const unsaved = useRef(false);

  const close = () => {
    unsaved.current = false;
    handle.close();
  };
  // While it asks, the question is the layer that Back closes, and then this one is again.
  useLayer(isOpen && !isAsking, () => (unsaved.current ? setAsking(true) : close()));

  return (
    <Dialog.Root
      handle={handle}
      onOpenChange={(next, details) => {
        if (!next && unsaved.current) {
          details.cancel();
          setAsking(true);
        } else setOpen(next);
      }}
    >
      {({ payload }) => (
        <Dialog.Portal>
          <Dialog.Backdrop className={backdropClass} />
          <Dialog.Viewport
            style={isPhone ? visible : undefined}
            className="fixed inset-x-0 z-30 flex items-end pt-[max(12px,env(safe-area-inset-top))] tablet:inset-0 tablet:items-center tablet:justify-center tablet:p-4"
          >
            <Dialog.Popup
              ref={popup}
              // Without a mouse a field would bring up the keyboard before anyone has seen the dialog.
              initialFocus={() => (isTouch() ? popup.current : true)}
              className={cn(
                isPhone
                  ? "sheet w-full rounded-t-[22px] bg-floating pb-[env(safe-area-inset-bottom)] shadow-dialog outline-none"
                  : dialogClass,
                "flex max-h-full flex-col tablet:w-full tablet:max-w-110",
                className,
              )}
            >
              <div className="flex h-13 shrink-0 items-center justify-between pr-2 pl-5 max-tablet:pl-4">
                <Dialog.Title className="truncate text-15 font-strong">
                  {typeof title === "string" ? title : payload !== undefined && title(payload)}
                </Dialog.Title>
                <Dialog.Close
                  render={
                    <IconButton label="Close">
                      <CloseIcon />
                    </IconButton>
                  }
                />
              </div>
              <Unsaved value={unsaved}>
                <DialogSurface>
                  {payload !== undefined && children(payload, close)}
                  <Confirm
                    open={isAsking}
                    onOpenChange={setAsking}
                    title="Discard your changes?"
                    body="What you changed here won’t be kept."
                    confirm="Discard"
                    onConfirm={close}
                  />
                </DialogSurface>
              </Unsaved>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}

/** What it is about. Scrolls between the title and the buttons when there isn't room for all of it. */
export const DialogBody = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div
    className={cn(
      "min-h-0 grow overflow-y-auto overscroll-contain px-5 pb-5 max-tablet:px-4",
      className,
    )}
  >
    {children}
  </div>
);

export const DialogButtons = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 justify-end gap-2 border-t border-line px-5 py-3 max-tablet:px-4 max-tablet:*:h-11 max-tablet:*:flex-1">
    {children}
  </div>
);
