import { Drawer } from "@base-ui/react/drawer";
import { Popover } from "@base-ui/react/popover";
import { type ReactElement, type RefObject, useEffect, useRef, useState } from "react";

import { MOD } from "#/lib/keys.ts";
import { useLayer } from "#/lib/layers.ts";
import { isTouch, scaled, useIsPhone } from "#/lib/use-media.ts";
import { useVisibleArea } from "#/lib/use-visible-area.ts";
import { useFloating } from "#/ui/surface.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { DatePanel, type DateView } from "./date-panel.tsx";

/** The calendar with its field and buttons. The list is shorter. */
const TALLEST = 388;
const MARGIN = 12;

type MenuPlace = "bottom" | "top" | "sheet";

interface DateMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: Date;
  onChange: (date: Date) => void;
  onDone?: (date: Date) => void;
  doneLabel?: string;
  /** What the menu lines up with. */
  anchor: RefObject<HTMLElement | null>;
  align: "start" | "end";
  /** How far from the anchor's edges, for each of the two ways it can open. */
  below: { side: number; align: number };
  above: { side: number; align: number };
  /** Whether it may lie over its anchor when there is no room on either side. */
  mayCover?: boolean;
  /** The button that opens it. Leave out to open it from elsewhere. */
  trigger?: ReactElement<Record<string, unknown>>;
  /** Where the keyboard goes afterwards. */
  returnTo: () => HTMLElement | null;
}

/** A menu beside the button, or a sheet from the bottom where there is no room for one. */
export function DateMenu({
  open,
  onOpenChange,
  value,
  onChange,
  onDone,
  doneLabel,
  anchor,
  align,
  below,
  above,
  mayCover = false,
  trigger,
  returnTo,
}: DateMenuProps) {
  const isPhone = useIsPhone();
  const visible = useVisibleArea();
  const field = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<DateView>("list");
  const [before, setBefore] = useState(value);
  const [wasOpen, setWasOpen] = useState(open);
  const [place, setPlace] = useState<MenuPlace | null>(null);
  const popup = useFloating("flex max-h-[calc(100dvh---spacing(6))] w-75 flex-col overflow-hidden");
  useLayer(open, () => onOpenChange(false));

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setBefore(value);
      setView("list");
      setPlace(null);
    }
  }

  // Chosen once, with room for the calendar, so the menu never changes places while it is open.
  // Not a layout effect, because the anchor is around this and isn't there yet when both appear.
  useEffect(() => {
    if (!open || !anchor.current) return;
    const { top, bottom } = anchor.current.getBoundingClientRect();
    const roomBelow = innerHeight - bottom - below.side - MARGIN;
    const roomAbove = top - above.side - MARGIN;
    const tallest = scaled(TALLEST);
    const fits =
      Math.max(roomBelow, roomAbove) >= tallest ||
      (mayCover && innerHeight >= tallest + 2 * MARGIN);
    const side = roomBelow >= tallest || roomBelow >= roomAbove ? "bottom" : "top";
    // oxlint-disable-next-line react/set-state-in-effect -- It depends on where things are on the screen.
    setPlace(isPhone || !fits ? "sheet" : side);
  }, [open, anchor, below.side, above.side, mayCover, isPhone]);

  const changeOpen = (next: boolean, details: { reason: string; cancel: () => void }) => {
    if (next || details.reason !== "escape-key") {
      onOpenChange(next);
      return;
    }
    // Escape takes back what was chosen on the way: first out of the calendar, then out of the menu.
    onChange(before);
    if (view === "calendar") {
      details.cancel();
      setView("list");
    } else onOpenChange(false);
  };

  const contents = (
    <DatePanel
      value={value}
      onChange={onChange}
      onDone={(date) => {
        onChange(date);
        onOpenChange(false);
        onDone?.(date);
      }}
      doneLabel={doneLabel}
      view={view}
      onViewChange={setView}
      fieldRef={field}
      panelRef={panel}
    />
  );
  const initialFocus = () => (isTouch() ? panel.current : field.current);
  const offset = place === "top" ? above : below;

  return (
    <>
      <Popover.Root
        open={open && (place === "bottom" || place === "top")}
        onOpenChange={changeOpen}
      >
        {trigger && (
          <Tooltip label="Change the date" shortcut={`${MOD} .`}>
            <Popover.Trigger render={trigger} />
          </Tooltip>
        )}
        <Popover.Portal>
          <Popover.Positioner
            anchor={anchor}
            side={place === "top" ? "top" : "bottom"}
            align={align}
            alignOffset={offset.align}
            sideOffset={offset.side}
            collisionPadding={MARGIN}
            collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }}
            className="z-40"
          >
            <Popover.Popup
              initialFocus={initialFocus}
              finalFocus={returnTo}
              aria-label="When it goes out"
              className={popup}
            >
              {contents}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>

      <Drawer.Root open={open && place === "sheet"} onOpenChange={changeOpen}>
        <Drawer.Portal>
          <Drawer.Backdrop className="scrim fixed inset-0 z-50 bg-scrim opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-360 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0" />
          <Drawer.Viewport
            style={visible}
            className="fixed inset-x-0 z-50 flex items-end justify-center p-2 pt-[max(--spacing(2),env(safe-area-inset-top))] pb-[max(--spacing(2),var(--safe-bottom))]"
          >
            <Drawer.Popup
              initialFocus={initialFocus}
              finalFocus={returnTo}
              className="sheet flex max-h-full w-full max-w-110 flex-col overflow-hidden rounded-[22px] bg-floating shadow-dialog outline-none"
            >
              <Drawer.Title className="sr-only">When it goes out</Drawer.Title>
              <div className="flex h-4 shrink-0 items-end justify-center">
                <span className="h-1 w-9 rounded-full bg-fill-strong" />
              </div>
              {/* With a mouse, only the edge above drags the sheet. In here, a press is a press. */}
              <Drawer.Content className="flex min-h-0 flex-col">{contents}</Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}
