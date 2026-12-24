import { Popover } from "@base-ui/react/popover";
import { useState } from "react";

import { useIsPhone } from "#/lib/use-media.ts";
import { useLayer } from "#/state/layers.ts";
import { useFloating } from "#/ui/surface.tsx";

import { altCard } from "./alt.tsx";

/** What someone wrote about a photo. One card for all of them. */
export function AltCard() {
  const isPhone = useIsPhone();
  const [isOpen, setOpen] = useState(false);
  useLayer(isOpen && isPhone, () => altCard.close());
  const popup = useFloating("max-h-(--available-height) w-72 overflow-y-auto p-4");
  return (
    <Popover.Root handle={altCard} onOpenChange={setOpen}>
      {({ payload }) => (
        <Popover.Portal>
          <Popover.Positioner
            side="top"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-40"
          >
            <Popover.Popup className={popup}>
              <Popover.Title className="text-13 text-ink-3">Description</Popover.Title>
              <Popover.Description className="mt-1 text-14 wrap-anywhere whitespace-pre-wrap text-ink">
                {payload}
              </Popover.Description>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}
