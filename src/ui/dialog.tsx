import { AlertDialog } from "@base-ui/react/alert-dialog";
import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";
import { useLayer } from "#/state/layers.ts";

import { Button } from "./button.tsx";

export const backdropClass =
  "scrim fixed inset-0 z-30 bg-scrim transition-opacity duration-200 ease-soft data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-140";

export const dialogClass =
  "pop rounded-2xl bg-floating shadow-dialog outline-none data-starting-style:translate-y-1 data-starting-style:scale-97 data-ending-style:scale-98";

interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  body: ReactNode;
  confirm: string;
  onConfirm: () => void;
  /** Where the keyboard goes afterwards. */
  returnTo?: () => HTMLElement | null;
}

/** Asks before doing something that can't be undone. */
export function Confirm({
  open,
  onOpenChange,
  title,
  body,
  confirm,
  onConfirm,
  returnTo,
}: ConfirmProps) {
  useLayer(open, () => onOpenChange(false));
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={backdropClass} />
        <AlertDialog.Viewport className="fixed inset-0 z-30 grid place-items-center p-4">
          <AlertDialog.Popup
            finalFocus={returnTo}
            className={cn(dialogClass, "w-full max-w-88 p-5")}
          >
            <AlertDialog.Title className="text-16 font-strong">{title}</AlertDialog.Title>
            <AlertDialog.Description className="mt-1.5 text-14 text-pretty text-ink-2">
              {body}
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2 max-tablet:*:h-11 max-tablet:*:flex-1">
              <AlertDialog.Close render={<Button variant="outline">Cancel</Button>} />
              <AlertDialog.Close
                render={
                  <Button variant="danger" onClick={onConfirm}>
                    {confirm}
                  </Button>
                }
              />
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
